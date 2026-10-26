-- GreenCommute pilot invitation system, user approval, metrics, and enforcement.
--
-- Gated closed pilot flow:
--   1. An admin generates an invitation (admin_generate_invitation) and shares
--      the code out-of-band.
--   2. The invitee signs in with their phone/email OTP and redeems the code
--      (redeem_invitation) — the code is validated server-side: status, expiry,
--      usage limit, and contact binding (email/phone) when set.
--   3. The account stays 'invited' until an admin approves it
--      (admin_approve_user) — approving is what places the user in the pilot
--      allowlist. Suspension (admin_suspend_user) removes access.
--   4. is_user_pilot_allowed() is enforced at every server gate (ride publish,
--      ride requests, profile RLS views), so the frontend cannot bypass it.
--
-- Public signup mode: when ENABLE_PUBLIC_SIGNUP = true, complete_pilot_profile
-- activates accounts directly and no invitation is required.
--
-- Hardening included in this migration:
--   * handle_new_user no longer trusts client-supplied account_status metadata
--     (previously a client could pass {account_status: 'active'} in OTP options
--     and self-activate — a real bypass).
--   * complete_pilot_profile only activates invited accounts when
--     ENABLE_PUBLIC_SIGNUP is true; otherwise they remain pending approval.
--   * validate_ride_publish now also requires is_user_pilot_allowed(driver).

-- ---------------------------------------------------------------------------
-- 1. Invitations table
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'pilot_invitation_status') then
    create type public.pilot_invitation_status as enum ('pending', 'used', 'revoked', 'expired');
  end if;
end
$$;

create table public.pilot_invitations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  email text,
  phone text,
  role_hint public.role_hint not null default 'rider',
  cohort text,
  status public.pilot_invitation_status not null default 'pending',
  max_uses integer not null default 1
    constraint pilot_invitations_max_uses_range check (max_uses between 1 and 100),
  uses integer not null default 0
    constraint pilot_invitations_uses_nonnegative check (uses >= 0),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz,
  used_by_user_id uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);

comment on table public.pilot_invitations is
  'Invitation codes for the closed pilot. No client writes — redemption and
  management go through RPCs (redeem_invitation, admin_*_invitation).';
comment on column public.pilot_invitations.email is
  'Optional contact binding: only an account with this email may redeem the code.';
comment on column public.pilot_invitations.phone is
  'Optional contact binding: only an account with this phone may redeem the code.';

create index pilot_invitations_status_idx on public.pilot_invitations (status);
create index pilot_invitations_created_idx on public.pilot_invitations (created_at desc);

alter table public.pilot_invitations enable row level security;

-- Admins may read invitations; nobody writes directly from the client.
create policy pilot_invitations_select_staff
  on public.pilot_invitations
  for select
  to authenticated
  using (public.is_moderator());

grant select on public.pilot_invitations to authenticated;
grant all on public.pilot_invitations to service_role;

-- ---------------------------------------------------------------------------
-- 2. Admin: generate an invitation
-- ---------------------------------------------------------------------------
create or replace function public.admin_generate_invitation(
  p_email text default null,
  p_phone text default null,
  p_role_hint public.role_hint default 'rider',
  p_cohort text default null,
  p_expires_at timestamptz default null,
  p_max_uses integer default 1
)
returns public.pilot_invitations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_row public.pilot_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_max_uses is null or p_max_uses < 1 or p_max_uses > 100 then
    raise exception 'max_uses must be between 1 and 100' using errcode = 'check_violation';
  end if;

  if nullif(trim(coalesce(p_email, '')), '') is not null
     and nullif(trim(coalesce(p_phone, '')), '') is not null then
    raise exception 'An invitation cannot be bound to both an email and a phone'
      using errcode = 'check_violation';
  end if;

  -- Collision-safe human-readable code: RL-XXXXXXXX (hex has no ambiguous chars).
  loop
    v_code := 'RL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.pilot_invitations where code = v_code);
  end loop;

  insert into public.pilot_invitations (
    code, email, phone, role_hint, cohort, max_uses, created_by, expires_at
  )
  values (
    v_code,
    nullif(trim(coalesce(p_email, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    p_role_hint,
    nullif(trim(coalesce(p_cohort, '')), ''),
    p_max_uses,
    auth.uid(),
    p_expires_at
  )
  returning * into v_row;

  perform public.log_admin_action(
    'pilot.invitation_generated',
    'invitation',
    v_code,
    jsonb_build_object(
      'email', p_email, 'phone', p_phone, 'role_hint', p_role_hint,
      'cohort', p_cohort, 'max_uses', p_max_uses, 'expires_at', p_expires_at
    )
  );

  return v_row;
end;
$$;

comment on function public.admin_generate_invitation(text, text, public.role_hint, text, timestamptz, integer) is
  'Admin-only: create an invitation code. Optionally bound to an email or phone
  and/or a cohort, with an expiry and usage limit.';

revoke all on function public.admin_generate_invitation(text, text, public.role_hint, text, timestamptz, integer) from public;
grant execute on function public.admin_generate_invitation(text, text, public.role_hint, text, timestamptz, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Admin: list invitations
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_invitations()
returns table (
  invitation_id uuid,
  code text,
  email text,
  phone text,
  role_hint public.role_hint,
  cohort text,
  status public.pilot_invitation_status,
  max_uses integer,
  uses integer,
  created_by_name text,
  created_at timestamptz,
  expires_at timestamptz,
  used_by_user_id uuid,
  used_by_name text,
  used_at timestamptz,
  revoked_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select
    i.id,
    i.code,
    i.email,
    i.phone,
    i.role_hint,
    i.cohort,
    i.status,
    i.max_uses,
    i.uses,
    creator.full_name,
    i.created_at,
    i.expires_at,
    i.used_by_user_id,
    used.full_name,
    i.used_at,
    i.revoked_at
  from public.pilot_invitations i
  left join public.profiles creator on creator.id = i.created_by
  left join public.profiles used on used.id = i.used_by_user_id
  order by i.created_at desc;
end;
$$;

comment on function public.admin_list_invitations() is
  'Admin-only: all pilot invitations with redemption info.';

revoke all on function public.admin_list_invitations() from public;
grant execute on function public.admin_list_invitations() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Admin: revoke an invitation
-- ---------------------------------------------------------------------------
create or replace function public.admin_revoke_invitation(
  p_invitation_id uuid,
  p_reason text default null
)
returns public.pilot_invitations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.pilot_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  update public.pilot_invitations
  set status = 'revoked'::public.pilot_invitation_status, revoked_at = timezone('utc', now())
  where id = p_invitation_id and status = 'pending'
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Invitation not found or not pending' using errcode = 'P0002';
  end if;

  perform public.log_admin_action(
    'pilot.invitation_revoked',
    'invitation',
    v_row.code,
    jsonb_build_object('invitation_id', p_invitation_id),
    p_reason
  );

  return v_row;
end;
$$;

comment on function public.admin_revoke_invitation(uuid, text) is
  'Admin-only: revoke a pending invitation. Already-used invitations cannot be revoked.';

revoke all on function public.admin_revoke_invitation(uuid, text) from public;
grant execute on function public.admin_revoke_invitation(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Invitee: redeem an invitation (server-validated)
-- ---------------------------------------------------------------------------
create or replace function public.redeem_invitation(p_code text)
returns public.pilot_invitations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_inv public.pilot_invitations%rowtype;
  v_profile_email text;
  v_profile_phone text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if v_code = '' then
    raise exception 'Invitation code is required' using errcode = 'check_violation';
  end if;

  select * into v_inv
  from public.pilot_invitations
  where code = v_code
  for update;

  if v_inv.id is null then
    raise exception 'Invalid invitation code' using errcode = 'P0002';
  end if;

  -- Idempotent: the same user re-submitting a code they already redeemed is fine.
  if v_inv.used_by_user_id = v_uid then
    return v_inv;
  end if;

  if v_inv.status = 'revoked' then
    raise exception 'This invitation has been revoked' using errcode = 'check_violation';
  end if;

  if v_inv.status = 'expired'
     or (v_inv.expires_at is not null and v_inv.expires_at < timezone('utc', now())) then
    update public.pilot_invitations
    set status = 'expired'::public.pilot_invitation_status
    where id = v_inv.id;
    raise exception 'This invitation has expired' using errcode = 'check_violation';
  end if;

  if v_inv.uses >= v_inv.max_uses then
    raise exception 'This invitation has already been used' using errcode = 'check_violation';
  end if;

  -- Contact binding: the invitation may target a specific email or phone.
  select email, phone into v_profile_email, v_profile_phone
  from public.profiles
  where id = v_uid;

  if v_inv.email is not null
     and lower(coalesce(v_profile_email, '')) <> lower(v_inv.email) then
    raise exception 'This invitation is linked to a different email address'
      using errcode = 'check_violation';
  end if;

  if v_inv.phone is not null and v_profile_phone is distinct from v_inv.phone then
    raise exception 'This invitation is linked to a different phone number'
      using errcode = 'check_violation';
  end if;

  update public.pilot_invitations
  set
    uses = uses + 1,
    used_by_user_id = v_uid,
    used_at = timezone('utc', now()),
    status = case
      when uses + 1 >= max_uses then 'used'::public.pilot_invitation_status
      else status
    end
  where id = v_inv.id
  returning * into v_inv;

  -- Tag the account with the invitation cohort. The account stays 'invited'
  -- until an admin approves it (unless public signup is enabled — the
  -- complete_pilot_profile RPC handles that).
  update public.profiles
  set pilot_cohort = coalesce(v_inv.cohort, pilot_cohort), updated_at = timezone('utc', now())
  where id = v_uid;

  perform public.log_admin_action(
    'pilot.invitation_redeemed',
    'invitation',
    v_inv.code,
    jsonb_build_object('user_id', v_uid)
  );

  return v_inv;
end;
$$;

comment on function public.redeem_invitation(text) is
  'Redeems an invitation code for the current user. Validates status, expiry,
  usage limit and contact binding. Idempotent per user per code.';

revoke all on function public.redeem_invitation(text) from public;
grant execute on function public.redeem_invitation(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Admin: approve a user (places them in the pilot)
-- ---------------------------------------------------------------------------
create or replace function public.admin_approve_user(
  p_user_id uuid,
  p_reason text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'check_violation';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Admins cannot approve themselves' using errcode = 'check_violation';
  end if;

  select * into v_row from public.profiles where id = p_user_id;
  if v_row.id is null then
    raise exception 'User not found' using errcode = 'foreign_key_violation';
  end if;

  if v_row.account_status is distinct from 'invited' then
    raise exception 'Only invited accounts awaiting approval can be approved'
      using errcode = 'check_violation';
  end if;

  -- Opt out of the profile field protection so the definer function may write.
  perform set_config('greencommute.allow_profile_setup', 'true', true);
  update public.profiles
  set account_status = 'active'::public.account_status, updated_at = timezone('utc', now())
  where id = p_user_id
  returning * into v_row;
  perform set_config('greencommute.allow_profile_setup', 'false', true);

  perform public.log_admin_action(
    'user.approved',
    'user',
    p_user_id::text,
    jsonb_build_object('account_status', 'invited'::text, 'new_status', 'active'::text),
    p_reason
  );

  return v_row;
end;
$$;

comment on function public.admin_approve_user(uuid, text) is
  'Admin-only: approve an invited account for the pilot (sets account_status to
  active). This is the only way an invited user gains access in allowlist mode.';

revoke all on function public.admin_approve_user(uuid, text) from public;
grant execute on function public.admin_approve_user(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Admin: pilot metrics
-- ---------------------------------------------------------------------------
create or replace function public.admin_pilot_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'pilot_mode', public.get_pilot_mode(),
    'users', jsonb_build_object(
      'total', (select count(*) from public.profiles),
      'invited', (select count(*) from public.profiles where account_status = 'invited'),
      'active', (select count(*) from public.profiles where account_status = 'active'),
      'suspended', (select count(*) from public.profiles where account_status = 'suspended'),
      'banned', (select count(*) from public.profiles where account_status = 'banned'),
      'admins', (select count(*) from public.user_roles where role = 'admin'),
      'drivers', (select count(*) from public.profiles where role_hint in ('driver', 'both')),
      'riders', (select count(*) from public.profiles where role_hint in ('rider', 'both')),
      'joined_last_7d', (select count(*) from public.profiles where created_at >= timezone('utc', now()) - interval '7 days'),
      'signed_in_last_7d', (select count(*) from auth.users where last_sign_in_at >= timezone('utc', now()) - interval '7 days')
    ),
    'rides', jsonb_build_object(
      'total', (select count(*) from public.rides),
      'active', (select count(*) from public.rides where status = 'active'),
      'completed', (select count(*) from public.rides where status = 'completed'),
      'cancelled', (select count(*) from public.rides where status = 'cancelled'),
      'published_last_7d', (select count(*) from public.rides where created_at >= timezone('utc', now()) - interval '7 days')
    ),
    'ride_requests', jsonb_build_object(
      'total', (select count(*) from public.ride_requests),
      'pending', (select count(*) from public.ride_requests where status = 'pending'),
      'accepted', (select count(*) from public.ride_requests where status = 'accepted'),
      'rejected', (select count(*) from public.ride_requests where status = 'rejected'),
      'cancelled', (select count(*) from public.ride_requests where status = 'cancelled'),
      'last_7d', (select count(*) from public.ride_requests where created_at >= timezone('utc', now()) - interval '7 days')
    ),
    'verifications', jsonb_build_object(
      'identity_pending', (select count(*) from public.identity_verifications where status = 'pending'),
      'identity_verified', (select count(*) from public.identity_verifications where status = 'verified'),
      'driver_items_pending', (select count(*) from public.driver_verifications where status = 'pending'),
      'driver_items_verified', (select count(*) from public.driver_verifications where status = 'verified')
    ),
    'invitations', jsonb_build_object(
      'total', (select count(*) from public.pilot_invitations),
      'pending', (select count(*) from public.pilot_invitations where status = 'pending'),
      'used', (select count(*) from public.pilot_invitations where status = 'used'),
      'revoked', (select count(*) from public.pilot_invitations where status = 'revoked'),
      'expired', (select count(*) from public.pilot_invitations where status = 'expired')
    )
  ) into v_result;

  return v_result;
end;
$$;

comment on function public.admin_pilot_metrics() is
  'Admin-only: aggregate pilot usage metrics (users, rides, requests,
  verifications, invitations) as JSONB.';

revoke all on function public.admin_pilot_metrics() from public;
grant execute on function public.admin_pilot_metrics() to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Harden signup: never trust client-supplied account status
-- ---------------------------------------------------------------------------
-- Previously the profile was activated when the auth user carried
-- raw_user_meta_data.account_status = 'active'. A client controls that metadata
-- via signInWithOtp({ options: { data: ... } }) — an activation bypass. All new
-- accounts now start 'invited' (pending approval).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, account_status)
  values (
    new.id,
    new.email,
    nullif(coalesce(new.raw_user_meta_data->>'full_name', ''), ''),
    'invited'::public.account_status
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 9. Profile completion: activate only when public signup is enabled
-- ---------------------------------------------------------------------------
-- Invite-only mode: completing the profile keeps the account 'invited' until an
-- admin approves it. Public signup mode: accounts are activated immediately.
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
  current_status public.account_status;
  v_public_signup boolean;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'Full name is required' using errcode = 'check_violation';
  end if;

  select account_status into current_status
  from public.profiles
  where id = auth.uid();

  if current_status is null then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if current_status in ('suspended', 'banned') then
    raise exception 'Account is disabled' using errcode = '42501';
  end if;

  -- Invite-only pilots must go through admin approval; public signup activates
  -- immediately. Already-active accounts (approved) are never downgraded.
  v_public_signup := public.pilot_config_bool('ENABLE_PUBLIC_SIGNUP', false);

  perform set_config('greencommute.allow_profile_setup', 'true', true);

  update public.profiles
  set
    full_name = trim(p_full_name),
    phone = nullif(trim(coalesce(p_phone, '')), ''),
    email = nullif(trim(coalesce(p_email, '')), ''),
    avatar_url = nullif(trim(coalesce(p_avatar_url, '')), ''),
    role_hint = p_role_hint,
    account_status = case
      when account_status = 'invited' and v_public_signup then 'active'::public.account_status
      else account_status
    end,
    updated_at = timezone('utc', now())
  where id = auth.uid()
  returning * into result;

  perform set_config('greencommute.allow_profile_setup', 'false', true);

  return result;
end;
$$;

comment on function public.complete_pilot_profile is
  'Completes closed-pilot onboarding. In invite-only mode the account stays
  pending approval; in public signup mode it is activated.';

-- ---------------------------------------------------------------------------
-- 10. Enforce pilot access at ride publish time (database level)
-- ---------------------------------------------------------------------------
-- Extends the publish gate with the pilot membership check: only approved pilot
-- participants can publish rides, regardless of what the client does.
create or replace function public.validate_ride_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only publishing-state writes are validated. Completed/cancelled rides are historical.
  if new.status is distinct from 'active' then
    return new;
  end if;

  -- Closed-pilot access gate (new rides only).
  if tg_op = 'INSERT'
     and not public.is_user_pilot_allowed(new.driver_id) then
    raise exception 'Only approved pilot participants can publish rides'
      using errcode = '42501';
  end if;

  -- Closed-pilot driver verification gate (new rides only).
  if tg_op = 'INSERT'
     and public.driver_verification_required()
     and not public.driver_verification_complete(new.driver_id) then
    raise exception 'Driver verification is required before publishing rides'
      using errcode = 'check_violation';
  end if;

  if new.seats_available < 1 then
    raise exception 'Seats available must be at least 1' using errcode = 'check_violation';
  end if;

  if new.departure_time <= timezone('utc', now()) then
    raise exception 'Departure time must be in the future' using errcode = 'check_violation';
  end if;

  if new.is_free and new.price_per_km is not null then
    raise exception 'Free rides cannot carry a price per km' using errcode = 'check_violation';
  end if;

  if not new.is_free and new.price_per_km is not null and new.price_per_km < 0 then
    raise exception 'Price per km cannot be negative' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

comment on function public.validate_ride_publish() is
  'Rejects invalid active rides: unapproved drivers, unverified drivers (when
  required), seats below 1, past departure, free rides with a price, negative prices.';

-- ---------------------------------------------------------------------------
-- 11. Schema safety net
-- ---------------------------------------------------------------------------
do $$
declare
  v_issue text;
begin
  -- public_profiles must never expose pilot-internal columns.
  select string_agg(column_name, ', ' order by column_name)
    into v_issue
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'public_profiles'
    and column_name in ('email', 'phone', 'account_status', 'verification_status');

  if v_issue is not null then
    raise exception 'public_profiles must not expose private columns: %', v_issue;
  end if;
end
$$;