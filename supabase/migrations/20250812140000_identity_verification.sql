-- Identity verification architecture for closed pilot
-- Provider-independent metadata only — no raw government ID storage.

-- Add expired state to verification enum
alter type public.verification_status add value if not exists 'expired';

-- Provider identifiers (extensible for HyperVerge, Onfido, etc.)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'verification_provider') then
    create type public.verification_provider as enum (
      'manual',
      'hyperverge',
      'onfido',
      'regional'
    );
  end if;
end
$$;

-- Closed-pilot admins who may manually review verifications
create table if not exists public.pilot_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

comment on table public.pilot_admins is
  'Closed-pilot operators allowed to review identity verifications. Not a production RBAC system.';

-- Minimal verification metadata (no document blobs)
create table public.identity_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider public.verification_provider not null default 'manual',
  status public.verification_status not null default 'pending',
  provider_session_id text,
  provider_result_ref text,
  expires_at timestamptz,
  submitted_at timestamptz not null default timezone('utc', now()),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  review_notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint identity_verifications_provider_session_unique
    unique (provider, provider_session_id)
);

comment on table public.identity_verifications is
  'Identity verification attempts. Stores provider refs only — never raw government ID documents.';
comment on column public.identity_verifications.provider_session_id is
  'Opaque external session/check id from the KYC provider.';
comment on column public.identity_verifications.provider_result_ref is
  'Opaque provider result reference for audits; not exposed to other users.';
comment on column public.identity_verifications.review_notes is
  'Internal pilot notes. Visible to admins and the subject user only via own-record RLS.';

create index identity_verifications_user_id_idx on public.identity_verifications (user_id);
create index identity_verifications_status_idx on public.identity_verifications (status);
create index identity_verifications_pending_idx
  on public.identity_verifications (submitted_at)
  where status = 'pending';

create trigger identity_verifications_set_updated_at
  before update on public.identity_verifications
  for each row
  execute function public.set_updated_at();

-- Sync profiles.verification_status from latest verification row
create or replace function public.sync_profile_verification_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  latest_status public.verification_status;
begin
  select iv.status into latest_status
  from public.identity_verifications iv
  where iv.user_id = coalesce(new.user_id, old.user_id)
  order by iv.created_at desc
  limit 1;

  if latest_status is not null then
    update public.profiles
    set verification_status = latest_status, updated_at = timezone('utc', now())
    where id = coalesce(new.user_id, old.user_id);
  end if;

  return coalesce(new, old);
end;
$$;

create trigger identity_verifications_sync_profile
  after insert or update of status on public.identity_verifications
  for each row
  execute function public.sync_profile_verification_status();

-- Admin check helper
create or replace function public.is_pilot_admin(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.pilot_admins pa where pa.user_id = p_user_id
  );
$$;

revoke all on function public.is_pilot_admin(uuid) from public;
grant execute on function public.is_pilot_admin(uuid) to authenticated;

-- Safe status for the current user (no other users'' records)
create or replace function public.get_own_verification_status()
returns table (
  verification_id uuid,
  status public.verification_status,
  provider public.verification_provider,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  expires_at timestamptz,
  is_government_id_verified boolean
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

  return query
  select
    iv.id,
    iv.status,
    iv.provider,
    iv.submitted_at,
    iv.reviewed_at,
    iv.expires_at,
    (iv.status = 'verified'::public.verification_status) as is_government_id_verified
  from public.identity_verifications iv
  where iv.user_id = auth.uid()
  order by iv.created_at desc
  limit 1;
end;
$$;

grant execute on function public.get_own_verification_status() to authenticated;

-- Start verification (user-initiated; pilot uses manual provider)
create or replace function public.start_identity_verification(
  p_provider public.verification_provider default 'manual'
)
returns public.identity_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  existing public.identity_verifications%rowtype;
  created public.identity_verifications%rowtype;
  acct public.account_status;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select account_status into acct from public.profiles where id = auth.uid();
  if acct is distinct from 'active' then
    raise exception 'Only active accounts can start identity verification' using errcode = '42501';
  end if;

  select * into existing
  from public.identity_verifications
  where user_id = auth.uid()
    and status in ('pending', 'verified')
  order by created_at desc
  limit 1;

  if existing.id is not null then
    if existing.status = 'verified' then
      raise exception 'Identity is already verified' using errcode = 'check_violation';
    end if;
    return existing;
  end if;

  insert into public.identity_verifications (
    user_id,
    provider,
    status,
    provider_session_id,
    expires_at
  )
  values (
    auth.uid(),
    p_provider,
    'pending',
    gen_random_uuid()::text,
    timezone('utc', now()) + interval '30 days'
  )
  returning * into created;

  return created;
end;
$$;

grant execute on function public.start_identity_verification(public.verification_provider) to authenticated;

-- Admin manual review (closed pilot only)
create or replace function public.admin_review_verification(
  p_verification_id uuid,
  p_decision public.verification_status,
  p_review_notes text default null
)
returns public.identity_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.identity_verifications%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_decision not in ('verified', 'rejected', 'expired') then
    raise exception 'Decision must be verified, rejected, or expired' using errcode = 'check_violation';
  end if;

  update public.identity_verifications
  set
    status = p_decision,
    reviewed_at = timezone('utc', now()),
    reviewed_by = auth.uid(),
    review_notes = nullif(trim(coalesce(p_review_notes, '')), ''),
    updated_at = timezone('utc', now())
  where id = p_verification_id
    and status = 'pending'
  returning * into row;

  if row.id is null then
    raise exception 'Verification not found or not pending review' using errcode = 'P0002';
  end if;

  return row;
end;
$$;

grant execute on function public.admin_review_verification(uuid, public.verification_status, text) to authenticated;

-- Admin list pending verifications
create or replace function public.admin_list_pending_verifications()
returns table (
  verification_id uuid,
  user_id uuid,
  full_name text,
  email text,
  provider public.verification_provider,
  submitted_at timestamptz,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select
    iv.id,
    iv.user_id,
    p.full_name,
    p.email,
    iv.provider,
    iv.submitted_at,
    iv.expires_at
  from public.identity_verifications iv
  join public.profiles p on p.id = iv.user_id
  where iv.status = 'pending'
  order by iv.submitted_at asc;
end;
$$;

grant execute on function public.admin_list_pending_verifications() to authenticated;

-- Provider callback handler (webhook-ready; service role only in production)
create or replace function public.handle_verification_provider_callback(
  p_provider public.verification_provider,
  p_provider_session_id text,
  p_decision public.verification_status,
  p_provider_result_ref text default null
)
returns public.identity_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.identity_verifications%rowtype;
begin
  if p_provider_session_id is null or length(trim(p_provider_session_id)) = 0 then
    raise exception 'provider_session_id is required' using errcode = 'check_violation';
  end if;

  if p_decision not in ('verified', 'rejected', 'expired', 'pending') then
    raise exception 'Invalid callback decision' using errcode = 'check_violation';
  end if;

  update public.identity_verifications
  set
    status = p_decision,
    provider_result_ref = coalesce(nullif(trim(p_provider_result_ref), ''), provider_result_ref),
    reviewed_at = case when p_decision in ('verified', 'rejected', 'expired') then timezone('utc', now()) else reviewed_at end,
    updated_at = timezone('utc', now())
  where provider = p_provider
    and provider_session_id = p_provider_session_id
  returning * into row;

  if row.id is null then
    raise exception 'Verification session not found' using errcode = 'P0002';
  end if;

  return row;
end;
$$;

revoke all on function public.handle_verification_provider_callback(public.verification_provider, text, public.verification_status, text) from public;
grant execute on function public.handle_verification_provider_callback(public.verification_provider, text, public.verification_status, text) to service_role;

-- RLS
alter table public.identity_verifications enable row level security;
alter table public.pilot_admins enable row level security;

create policy identity_verifications_select_own
  on public.identity_verifications
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_pilot_admin());

-- No direct insert/update/delete from clients — use RPCs only

create policy pilot_admins_select_self
  on public.pilot_admins
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_pilot_admin());

grant select on public.identity_verifications to authenticated;
grant select on public.pilot_admins to authenticated;
grant all on public.identity_verifications to service_role;
grant all on public.pilot_admins to service_role;

-- Public-safe boolean on profiles (no KYC metadata exposed)
create or replace view public.public_profiles
with (security_invoker = false)
as
select
  p.id,
  p.full_name,
  p.avatar_url,
  p.role_hint,
  p.rating_avg,
  p.rating_count,
  (p.verification_status = 'verified'::public.verification_status) as identity_verified
from public.profiles p
where p.account_status = 'active';

comment on view public.public_profiles is
  'Public-safe profile fields. identity_verified is true only when backend confirmed verification — never self-reported.';
