-- Registration and organization-scoped offer-ride document review.
--
-- Registration verifies the account automatically. Government-ID verification
-- is not part of this product. Offering a ride still requires review of the
-- vehicle/RC and insurance submissions.

begin;

-- Existing active members are already registered and should use the same
-- account-verification state as newly completed profiles.
update public.profiles
set verification_status = 'verified'::public.verification_status,
    updated_at = timezone('utc', now())
where account_status = 'active'
  and verification_status is distinct from 'verified'::public.verification_status;

-- Registration completion is the account-verification event. Preserve the
-- existing profile protections for suspended and banned accounts.
create or replace function public.complete_pilot_profile(
  p_full_name text,
  p_phone text default null,
  p_email text default null,
  p_avatar_url text default null,
  p_role_hint public.role_hint default 'rider'
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.profiles;
  v_uid uuid := auth.uid();
  v_email text;
  v_phone text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'Full name is required' using errcode = 'check_violation';
  end if;

  select
    coalesce(nullif(trim(p_email), ''), u.email),
    coalesce(nullif(trim(p_phone), ''), u.phone)
  into v_email, v_phone
  from auth.users u
  where u.id = v_uid;

  perform set_config('greencommute.allow_profile_setup', 'true', true);

  insert into public.profiles (
    id,
    full_name,
    email,
    phone,
    avatar_url,
    role_hint,
    account_status,
    verification_status,
    rating_avg,
    rating_count,
    created_at,
    updated_at
  )
  values (
    v_uid,
    trim(p_full_name),
    v_email,
    v_phone,
    nullif(trim(coalesce(p_avatar_url, '')), ''),
    p_role_hint,
    'active'::public.account_status,
    'verified'::public.verification_status,
    0,
    0,
    timezone('utc', now()),
    timezone('utc', now())
  )
  on conflict (id) do update set
    full_name = trim(p_full_name),
    email = coalesce(nullif(trim(v_email), ''), public.profiles.email),
    phone = coalesce(nullif(trim(v_phone), ''), public.profiles.phone),
    avatar_url = coalesce(nullif(trim(p_avatar_url), ''), public.profiles.avatar_url),
    role_hint = p_role_hint,
    account_status = case
      when public.profiles.account_status in ('suspended', 'banned') then public.profiles.account_status
      else 'active'::public.account_status
    end,
    verification_status = case
      when public.profiles.account_status in ('suspended', 'banned') then public.profiles.verification_status
      else 'verified'::public.verification_status
    end,
    updated_at = timezone('utc', now())
  returning * into result;

  perform set_config('greencommute.allow_profile_setup', 'false', true);
  return result;
end;
$$;

comment on function public.complete_pilot_profile is
  'Completes registration, activates the account, and marks account verification complete.';

-- Legacy identity rows no longer control account verification. Keep the table
-- for migration compatibility, but remove the old client/admin entry points.
create or replace function public.sync_profile_verification_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  return coalesce(new, old);
end;
$$;

drop trigger if exists identity_verifications_sync_profile on public.identity_verifications;

revoke all on function public.start_identity_verification(public.verification_provider) from authenticated;
revoke all on function public.get_own_verification_status() from authenticated;
revoke all on function public.admin_review_verification(uuid, public.verification_status, text) from authenticated;
revoke all on function public.admin_list_pending_verifications() from authenticated;

-- Organization admins and platform admins may review the two offer-ride
-- documents. Organization admins are restricted to their own organization.
create or replace function public.admin_set_driver_verification(
  p_user_id uuid,
  p_verification_type public.driver_verification_type,
  p_status public.verification_status,
  p_notes text default null,
  p_expires_at timestamptz default null
)
returns public.driver_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.driver_verifications%rowtype;
  v_actor_role public.app_roles;
  v_actor_org uuid;
  v_target_org uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  v_actor_role := public.user_role(auth.uid());
  if v_actor_role not in ('admin'::public.app_roles, 'moderator'::public.app_roles) then
    raise exception 'Admin or organization-admin access required' using errcode = '42501';
  end if;

  if p_user_id is null or p_verification_type not in ('vehicle', 'insurance') then
    raise exception 'A valid user and offer-a-ride document type are required'
      using errcode = 'check_violation';
  end if;

  if p_status not in ('pending', 'verified', 'rejected', 'expired') then
    raise exception 'Invalid review status' using errcode = 'check_violation';
  end if;

  select organization_id into v_actor_org
  from public.profiles
  where id = auth.uid();

  select organization_id into v_target_org
  from public.profiles
  where id = p_user_id;

  if v_actor_role = 'moderator' and v_target_org is distinct from v_actor_org then
    raise exception 'This submission is outside your organization scope' using errcode = '42501';
  end if;

  select * into v_row
  from public.driver_verifications
  where user_id = p_user_id
    and verification_type = p_verification_type
  for update;

  if v_row.id is null then
    raise exception 'No submitted document was found for this user' using errcode = 'P0002';
  end if;

  if p_status = 'verified' and nullif(trim(coalesce(v_row.document_url, '')), '') is null then
    raise exception 'An uploaded document is required before approval' using errcode = 'check_violation';
  end if;

  update public.driver_verifications
  set
    status = p_status,
    is_dev_mock = false,
    notes = nullif(trim(coalesce(p_notes, '')), ''),
    verified_at = case when p_status = 'verified' then timezone('utc', now()) else null end,
    expires_at = case
      when p_status = 'verified' then coalesce(p_expires_at, timezone('utc', now()) + interval '12 months')
      else p_expires_at
    end,
    reviewed_by = auth.uid(),
    updated_at = timezone('utc', now())
  where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.admin_list_driver_verifications()
returns table (
  user_id uuid,
  full_name text,
  email text,
  verification_type public.driver_verification_type,
  status public.verification_status,
  is_dev_mock boolean,
  document_url text,
  document_url_back text,
  metadata jsonb,
  notes text,
  verified_at timestamptz,
  expires_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_actor_role public.app_roles;
  v_actor_org uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  v_actor_role := public.user_role(auth.uid());
  if v_actor_role not in ('admin'::public.app_roles, 'moderator'::public.app_roles) then
    raise exception 'Admin or organization-admin access required' using errcode = '42501';
  end if;

  select organization_id into v_actor_org
  from public.profiles
  where id = auth.uid();

  return query
  select
    dv.user_id,
    p.full_name,
    p.email,
    dv.verification_type,
    dv.status,
    dv.is_dev_mock,
    dv.document_url,
    dv.document_url_back,
    dv.metadata,
    dv.notes,
    dv.verified_at,
    dv.expires_at,
    dv.updated_at
  from public.driver_verifications dv
  join public.profiles p on p.id = dv.user_id
  where dv.verification_type in ('vehicle', 'insurance')
    and (v_actor_role = 'admin'::public.app_roles or p.organization_id = v_actor_org)
  order by
    case when dv.status = 'pending' then 0 else 1 end,
    dv.updated_at desc;
end;
$$;

grant execute on function public.admin_set_driver_verification(uuid, public.driver_verification_type, public.verification_status, text, timestamptz) to authenticated;
grant execute on function public.admin_list_driver_verifications() to authenticated;

notify pgrst, 'reload schema';
commit;
