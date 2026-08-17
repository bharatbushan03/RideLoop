-- Driver verification for the closed pilot.
-- Adds pilot-tunable policy config (REQUIRE_DRIVER_VERIFICATION) and per-user driver
-- verification records (driving license, vehicle, insurance, background check).
-- Identity verification stays in identity_verifications; a "complete" driver has a
-- verified identity AND every driver item verified.
--
-- Privacy: driver_verifications rows are visible only to the subject user and pilot
-- admins. No client-side write access — all writes go through RPCs below.
-- Dev/mock records are explicit: is_dev_mock = true and notes begin DEVELOPMENT ONLY.

-- ---------------------------------------------------------------------------
-- 1. Pilot config (key/value, JSONB so future config can be non-boolean)
-- ---------------------------------------------------------------------------
create table public.pilot_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.pilot_config is
  'Pilot-tunable policy switches. Read via pilot_config_bool(); writes via admin_set_pilot_config() or service role.';

alter table public.pilot_config enable row level security;

create policy pilot_config_select_public
  on public.pilot_config
  for select
  to service_role
  using (true);

grant select on public.pilot_config to service_role;

-- Boolean reader; missing key falls back to p_default (callers choose fail-open/closed).
create or replace function public.pilot_config_bool(p_key text, p_default boolean default false)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (pc.value)::boolean from public.pilot_config pc where pc.key = p_key),
    p_default
  );
$$;

comment on function public.pilot_config_bool(text, boolean) is
  'Reads a pilot config boolean. Missing keys fall back to p_default — REQUIRES callers to choose the safe default.';

revoke all on function public.pilot_config_bool(text, boolean) from public;
grant execute on function public.pilot_config_bool(text, boolean) to authenticated;

-- Whether drivers must complete verification before publishing rides.
-- Fail-closed: if the config row is missing, verification is REQUIRED.
create or replace function public.driver_verification_required()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.pilot_config_bool('REQUIRE_DRIVER_VERIFICATION', true);
$$;

comment on function public.driver_verification_required() is
  'Fail-closed pilot switch: publishing rides requires driver verification unless an admin explicitly disables it.';

revoke all on function public.driver_verification_required() from public;
grant execute on function public.driver_verification_required() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Driver verification items
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'driver_verification_type') then
    create type public.driver_verification_type as enum (
      'driving_license',
      'vehicle',
      'insurance',
      'background_check'
    );
  end if;
end
$$;

create table public.driver_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  verification_type public.driver_verification_type not null,
  status public.verification_status not null default 'pending',
  provider public.verification_provider not null default 'manual',
  provider_session_id text,
  is_dev_mock boolean not null default false,
  notes text,
  verified_at timestamptz,
  expires_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint driver_verifications_user_type_unique unique (user_id, verification_type)
);

comment on table public.driver_verifications is
  'Driver verification items (license/vehicle/insurance/background check). A missing row means the item is Not Started. No client-side writes — use RPCs.';
comment on column public.driver_verifications.is_dev_mock is
  'True for DEVELOPMENT ONLY mock/manual records created via dev_mark_driver_verification or seed. Never true for real verification.';
comment on column public.driver_verifications.notes is
  'Internal pilot notes. Visible to the subject user and admins only via own-record RLS.';

create index driver_verifications_user_id_idx on public.driver_verifications (user_id);
create index driver_verifications_status_idx on public.driver_verifications (status);

create trigger driver_verifications_set_updated_at
  before update on public.driver_verifications
  for each row
  execute function public.set_updated_at();

alter table public.driver_verifications enable row level security;

-- Subject user and pilot admins may read; no client insert/update/delete.
create policy driver_verifications_select_own
  on public.driver_verifications
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_pilot_admin());

grant select on public.driver_verifications to authenticated;
grant all on public.driver_verifications to service_role;

-- ---------------------------------------------------------------------------
-- 3. Completeness helper (used by the publish gate)
-- ---------------------------------------------------------------------------
create or replace function public.driver_verification_complete(p_user_id uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  id_status public.verification_status;
  item_type public.driver_verification_type;
  item_ok boolean;
begin
  if p_user_id is null then
    return false;
  end if;

  select p.verification_status into id_status
  from public.profiles p
  where p.id = p_user_id;

  if id_status is distinct from 'verified'::public.verification_status then
    return false;
  end if;

  foreach item_type in array array['driving_license', 'vehicle', 'insurance', 'background_check']::public.driver_verification_type[] loop
    select exists (
      select 1
      from public.driver_verifications dv
      where dv.user_id = p_user_id
        and dv.verification_type = item_type
        and dv.status = 'verified'::public.verification_status
        and (dv.expires_at is null or dv.expires_at > timezone('utc', now()))
    ) into item_ok;

    if not item_ok then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

comment on function public.driver_verification_complete(uuid) is
  'True when the user has a verified identity AND all four driver items verified (and not expired).';

revoke all on function public.driver_verification_complete(uuid) from public;
grant execute on function public.driver_verification_complete(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Private summary for the subject user (no other users'' records)
-- ---------------------------------------------------------------------------
create or replace function public.get_driver_verification_items()
returns table (
  verification_type public.driver_verification_type,
  status public.verification_status,
  provider public.verification_provider,
  provider_session_id text,
  is_dev_mock boolean,
  notes text,
  verified_at timestamptz,
  expires_at timestamptz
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
    dv.verification_type,
    dv.status,
    dv.provider,
    dv.provider_session_id,
    dv.is_dev_mock,
    dv.notes,
    dv.verified_at,
    dv.expires_at
  from public.driver_verifications dv
  where dv.user_id = auth.uid()
  order by dv.verification_type;
end;
$$;

comment on function public.get_driver_verification_items() is
  'The current user''s driver verification items. Missing items are Not Started. Never exposes other users'' records.';

revoke all on function public.get_driver_verification_items() from public;
grant execute on function public.get_driver_verification_items() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Dev-only mock/upsert (local pilot testing). Clearly marked DEVELOPMENT ONLY.
-- ---------------------------------------------------------------------------
create or replace function public.dev_mark_driver_verification(
  p_verification_type public.driver_verification_type,
  p_status public.verification_status
)
returns public.driver_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.driver_verifications%rowtype;
  acct public.account_status;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.pilot_config_bool('DEV_MOCK_VERIFICATION_ENABLED', false) then
    raise exception 'Dev mock verification is disabled in this environment' using errcode = 'check_violation';
  end if;

  select account_status into acct from public.profiles where id = auth.uid();
  if acct is distinct from 'active' then
    raise exception 'Only active accounts can manage driver verification' using errcode = '42501';
  end if;

  if p_status = 'unverified' then
    delete from public.driver_verifications
    where user_id = auth.uid() and verification_type = p_verification_type;
    return null;
  end if;

  if p_status not in ('pending', 'verified', 'rejected', 'expired') then
    raise exception 'Invalid status' using errcode = 'check_violation';
  end if;

  insert into public.driver_verifications (
    user_id, verification_type, status, provider, provider_session_id,
    is_dev_mock, notes, verified_at, expires_at, reviewed_by
  )
  values (
    auth.uid(),
    p_verification_type,
    p_status,
    'manual',
    'dev-mock-' || gen_random_uuid()::text,
    true,
    'DEVELOPMENT ONLY — mock/manual record, not a real verification.',
    case when p_status = 'verified' then timezone('utc', now()) else null end,
    case when p_status = 'verified' then timezone('utc', now()) + interval '30 days' else null end,
    auth.uid()
  )
  on conflict (user_id, verification_type) do update
  set
    status = excluded.status,
    provider = 'manual',
    provider_session_id = excluded.provider_session_id,
    is_dev_mock = true,
    notes = excluded.notes,
    verified_at = excluded.verified_at,
    expires_at = excluded.expires_at,
    reviewed_by = excluded.reviewed_by,
    updated_at = timezone('utc', now())
  returning * into row;

  return row;
end;
$$;

comment on function public.dev_mark_driver_verification(public.driver_verification_type, public.verification_status) is
  'DEVELOPMENT ONLY — lets the subject user mock driver verification locally. Refuses to run when DEV_MOCK_VERIFICATION_ENABLED is false. Records are always is_dev_mock = true.';

revoke all on function public.dev_mark_driver_verification(public.driver_verification_type, public.verification_status) from public;
grant execute on function public.dev_mark_driver_verification(public.driver_verification_type, public.verification_status) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Admin set (pilot admins manage real/manual verification records)
-- ---------------------------------------------------------------------------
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
  row public.driver_verifications%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'check_violation';
  end if;

  if p_status = 'unverified' then
    delete from public.driver_verifications
    where user_id = p_user_id and verification_type = p_verification_type;
    return null;
  end if;

  if p_status not in ('pending', 'verified', 'rejected', 'expired') then
    raise exception 'Invalid status' using errcode = 'check_violation';
  end if;

  insert into public.driver_verifications (
    user_id, verification_type, status, provider, provider_session_id,
    is_dev_mock, notes, verified_at, expires_at, reviewed_by
  )
  values (
    p_user_id,
    p_verification_type,
    p_status,
    'manual',
    null,
    false,
    nullif(trim(coalesce(p_notes, '')), ''),
    case when p_status = 'verified' then timezone('utc', now()) else null end,
    case when p_status = 'verified' then coalesce(p_expires_at, timezone('utc', now()) + interval '12 months') else p_expires_at end,
    auth.uid()
  )
  on conflict (user_id, verification_type) do update
  set
    status = excluded.status,
    notes = coalesce(excluded.notes, driver_verifications.notes),
    verified_at = excluded.verified_at,
    expires_at = excluded.expires_at,
    reviewed_by = excluded.reviewed_by,
    updated_at = timezone('utc', now())
  returning * into row;

  return row;
end;
$$;

comment on function public.admin_set_driver_verification(uuid, public.driver_verification_type, public.verification_status, text, timestamptz) is
  'Pilot admin: set another user''s driver verification item (manual review). Not a mock — is_dev_mock stays false.';

revoke all on function public.admin_set_driver_verification(uuid, public.driver_verification_type, public.verification_status, text, timestamptz) from public;
grant execute on function public.admin_set_driver_verification(uuid, public.driver_verification_type, public.verification_status, text, timestamptz) to authenticated;

-- Pilot admin may toggle policy config without code changes.
create or replace function public.admin_set_pilot_config(p_key text, p_value jsonb)
returns public.pilot_config
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.pilot_config%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_key is null or length(trim(p_key)) = 0 then
    raise exception 'config key is required' using errcode = 'check_violation';
  end if;

  insert into public.pilot_config (key, value)
  values (p_key, p_value)
  on conflict (key) do update
  set value = excluded.value, updated_at = timezone('utc', now())
  returning * into row;

  return row;
end;
$$;

revoke all on function public.admin_set_pilot_config(text, jsonb) from public;
grant execute on function public.admin_set_pilot_config(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Enforce the gate at ride publish time (database level)
-- ---------------------------------------------------------------------------
-- validate_ride_publish runs on INSERT of new active rides and on updates to
-- active rides. We gate only INSERTs so tightening requirements mid-pilot never
-- strands rides that were already published.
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
  'Rejects invalid active rides: unverified drivers (when required), seats below 1, past departure, free rides with a price, negative prices.';

-- ---------------------------------------------------------------------------
-- 8. Privacy safety net: driver verification internals never leak publicly
-- ---------------------------------------------------------------------------
do $$
declare
  leaked text;
begin
  select string_agg(column_name, ', ' order by column_name)
    into leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'public_profiles'
    and column_name in (
      'driver_verification_status',
      'driving_license_status',
      'vehicle_status',
      'insurance_status',
      'background_check_status',
      'is_dev_mock'
    );

  if leaked is not null then
    raise exception 'public_profiles must not expose driver verification internals: %', leaked;
  end if;
end
$$;
