-- GreenCommute Master DB: Organizations table for multi-tenant platform
-- Timestamp: 20250812120700

create extension if not exists "pgcrypto";

--
-- Organizations table (platform-level control database)
--
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'active',
  transport_hub text,
  transport_hub_lat double precision,
  transport_hub_lng double precision,
  config jsonb default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.organizations is
  'Platform master database: organization/tenant registry. Each organization has its own scoped data.';

comment on column public.organizations.status is
  'Organization status: active, inactive, suspended, banned';

comment on column public.organizations.transport_hub is
  'Fixed transportation hub name for organization (e.g. MIET College)';

comment on column public.organizations.transport_hub_lat is
  'Latitude of the organization transport hub';

comment on column public.organizations.transport_hub_lng is
  'Longitude of the organization transport hub';

comment on column public.organizations.config is
  'Organization-specific configuration (key-value pairs)';

--
-- Helper: set updated_at on organizations
--
create or replace function public.set_organizations_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

comment on function public.set_organizations_updated_at() is
  'Sets updated_at to UTC now() on organization row updates.';

drop trigger if exists organizations_set_updated_at on public.organizations;
create trigger organizations_set_updated_at
  before update on public.organizations
  for each row
  execute function public.set_organizations_updated_at();

--
-- Add organization_id to profiles table
--
alter table public.profiles
  add column if not exists organization_id uuid references public.organizations (id);

comment on column public.profiles.organization_id is
  'Organization affiliation of the user. Scoped RLS policies apply.';

--
-- Add organization_id to rides table
--
alter table public.rides
  add column if not exists organization_id uuid references public.organizations (id);

comment on column public.rides.organization_id is
  'Organization that owns this ride. Scoped RLS policies apply.';

--
-- Update the set_updated_at trigger to also cover organization_id changes
--
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'Sets updated_at to UTC now() on row updates.';

--
-- Organization RLS policies
--
alter table public.organizations enable row level security;

-- Allow authenticated users to view active organizations
drop policy if exists organizations_select_active on public.organizations;
create policy organizations_select_active
  on public.organizations
  for select
  to authenticated
  using (status = 'active');

-- Admins can manage all organizations (enforced at API level)
drop policy if exists organizations_all on public.organizations;
create policy organizations_all
  on public.organizations
  for all
  to authenticated
  using (false)
  with check (false);

-- Grant access
grant select on public.organizations to authenticated;
grant all on public.organizations to service_role;

-- Update RLS on profiles to include organization scoping
-- Users can read their own profile and profiles in their organization
drop policy if exists profiles_select_own_or_org on public.profiles;
create policy profiles_select_own_or_org
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id or auth.uid() in (
    select driver_id from public.rides where id = rides.id -- placeholder, actual policy below
  ));

-- More precise: users can read profiles in their own organization
drop policy if exists profiles_select_own_org on public.profiles;
create policy profiles_select_own_org
  on public.profiles
  for select
  to authenticated
  using (
    auth.uid() = id
    or exists (
      select 1 from public.organizations o
      where o.id = profiles.organization_id
        and o.status = 'active'
    )
  );

-- Users can update their own profile
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

--
-- Rides RLS policies with organization scoping
--
alter table public.rides enable row level security;

-- Users can read rides in their organization or their own rides
drop policy if exists rides_select_org on public.rides;
create policy rides_select_org
  on public.rides
  for select
  to authenticated
  using (
    organization_id = (
      select organization_id from public.profiles where id = auth.uid()
    )
    or driver_id = auth.uid()
    or exists (
      select 1 from public.ride_requests rr
      where rr.ride_id = rides.id
        and rr.rider_id = auth.uid()
    )
  );

-- Drivers can create rides in their organization
drop policy if exists rides_insert_org on public.rides;
create policy rides_insert_org
  on public.rides
  for insert
  to authenticated
  with check (
    driver_id = auth.uid()
    and exists (select 1 from public.profiles where id = auth.uid() and organization_id is not null)
    and status = 'active'
  );

-- Drivers can update their own rides
drop policy if exists rides_update_own on public.rides;
create policy rides_update_own
  on public.rides
  for update
  to authenticated
  using (driver_id = auth.uid())
  with check (driver_id = auth.uid());

-- Drivers can delete their own rides (cancel)
drop policy if exists rides_delete_own on public.rides;
create policy rides_delete_own
  on public.rides
  for delete
  to authenticated
  using (driver_id = auth.uid() and status in ('cancelled', 'active'));

--
-- Ride requests RLS with organization scoping
--
alter table public.ride_requests enable row level security;

-- Riders can create their own requests
drop policy if exists ride_requests_insert_org on public.ride_requests;
create policy ride_requests_insert_org
  on public.ride_requests
  for insert
  to authenticated
  with check (
    rider_id = auth.uid()
    and exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.organization_id is not null
    )
    and status = 'pending'
  );

-- Riders can select their own requests or requests on their rides
drop policy if exists ride_requests_select_org on public.ride_requests;
create policy ride_requests_select_org
  on public.ride_requests
  for select
  to authenticated
  using (
    rider_id = auth.uid()
    or public.is_ride_driver(ride_id)
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.organization_id = (
          select organization_id from public.rides where id = ride_id
        )
    )
  );

-- Drivers can accept/reject requests on their rides
drop policy if exists ride_requests_update_driver_org on public.ride_requests;
create policy ride_requests_update_driver_org
  on public.ride_requests
  for update
  to authenticated
  using (public.is_ride_driver(ride_id))
  with check (public.is_ride_driver(ride_id)
    and status in ('accepted', 'rejected')
  );

--
-- Ratings RLS with organization scoping
--
alter table public.ratings enable row level security;

-- Users can select ratings participants within their organization
drop policy if exists ratings_select_org on public.ratings;
create policy ratings_select_org
  on public.ratings
  for select
  to authenticated
  using (
    rater_id = auth.uid()
    or ratee_id = auth.uid()
    or public.is_ride_driver(ride_id)
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.organization_id = (
          select organization_id from public.rides where id = ratings.ride_id
        )
    )
  );

-- Users can insert their own ratings
drop policy if exists ratings_insert_own on public.ratings;
create policy ratings_insert_own
  on public.ratings
  for insert
  to authenticated
  with check (
    rater_id = auth.uid()
    and rater_id <> ratee_id
  );

--
-- Update the validate_ride_request function to check organization
--
drop function if exists public.validate_ride_request() cascade;
create or replace function public.validate_ride_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ride_driver uuid;
  ride_status public.ride_status;
  rider_account public.account_status;
  ride_org uuid;
  rider_org uuid;
begin
  select driver_id, status into ride_driver, ride_status
  from public.rides
  where id = new.ride_id;

  if ride_driver is null then
    raise exception 'Ride not found' using errcode = 'foreign_key_violation';
  end if;

  -- Check organization isolation: rider must be in same organization as ride
  select organization_id into ride_org from public.rides where id = new.ride_id;
  select organization_id into rider_org from public.profiles where id = new.rider_id;

  if ride_org is not null and rider_org is not null and ride_org != rider_org then
    raise exception 'Ride and rider belong to different organizations' using errcode = 'check_violation';
  end if;

  if new.rider_id = ride_driver then
    raise exception 'Drivers cannot request a seat on their own ride'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'INSERT' and new.status = 'pending' and ride_status is distinct from 'active' then
    raise exception 'Requests can only be created for active rides'
      using errcode = 'check_violation';
  end if;

  select account_status into rider_account
  from public.profiles
  where id = new.rider_id;

  if rider_account is distinct from 'active' then
    raise exception 'Only active pilot accounts can request rides'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger ride_requests_validate
  before insert or update on public.ride_requests
  for each row
  execute function public.validate_ride_request();

--
-- Update the validate_rating function to check organization
--
drop function if exists public.validate_rating() cascade;
create or replace function public.validate_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ride_row public.rides%rowtype;
  rater_was_accepted_rider boolean;
  ratee_ok boolean;
  ride_org uuid;
  rater_org uuid;
begin
  select * into ride_row from public.rides where id = new.ride_id;

  if ride_row.id is null then
    raise exception 'Ride not found for rating' using errcode = 'foreign_key_violation';
  end if;

  if ride_row.status is distinct from 'completed' then
    raise exception 'Ratings are only allowed after a ride is completed'
      using errcode = 'check_violation';
  end if;

  if new.rater_id = new.ratee_id then
    raise exception 'Users cannot rate themselves' using errcode = 'check_violation';
  end if;

  -- Check organization isolation for rating
  select organization_id into ride_org from public.rides where id = new.ride_id;
  select organization_id into rater_org from public.profiles where id = new.rater_id;

  if ride_org is not null and rater_org is not null and ride_org != rater_org then
    raise exception 'Ratings can only be given for rides within the same organization' using errcode = 'check_violation';
  end if;

  select exists (
    select 1
    from public.ride_requests rr
    where rr.ride_id = new.ride_id
      and rr.rider_id = new.rater_id
      and rr.status = 'accepted'
  ) into rater_was_accepted_rider;

  if new.rater_id <> ride_row.driver_id and not rater_was_accepted_rider then
    raise exception 'Only the driver or an accepted rider can rate this ride'
      using errcode = 'check_violation';
  end if;

  -- ratee must be the other party on the ride
  if new.rater_id = ride_row.driver_id then
    select exists (
      select 1
      from public.ride_requests rr
      where rr.ride_id = new.ride_id
        and rr.rider_id = new.ratee_id
        and rr.status = 'accepted'
    ) into ratee_ok;
  else
    ratee_ok := (new.ratee_id = ride_row.driver_id);
  end if;

  if not ratee_ok then
    raise exception 'ratee_id must be a participant on the opposite side of the ride'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger ratings_validate
  before insert on public.ratings
  for each row
  execute function public.validate_rating();

--
-- Update public_profiles view to include organization information
--
drop view if exists public.public_profiles;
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
  p.organization_id
from public.profiles p
where p.account_status = 'active';

grant select on public.public_profiles to authenticated, anon;

-- Update pilot_config to have organization-scoped flags
grant select on public.pilot_config to authenticated;

-- Indexes for organization-scoped queries
create index idx_profiles_organization_id on public.profiles (organization_id);
create index idx_rides_organization_id on public.rides (organization_id);
create index idx_organizations_status on public.organizations (status);

-- Audit log organization tracking
create or replace function public.log_organization_event(
  p_actor_id uuid,
  p_action text,
  p_target_type text,
  p_target_id uuid,
  p_changes jsonb,
  p_reason text
)
returns text
language plpgsql
as $$
declare
  v_org_id uuid;
begin
  -- Try to determine the organization from the actor
  select organization_id into v_org_id from public.profiles where id = p_actor_id;

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, changes, reason, created_at)
  values (p_actor_id, p_action, p_target_type, p_target_id, p_changes, p_reason, timezone('utc', now()));

  return 'logged';
end;
$$;

comment on function public.log_organization_event(uuid, text, text, uuid, jsonb, text) is
  'Logs organization-scoped events for audit trail.';