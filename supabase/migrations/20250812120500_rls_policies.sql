-- Row Level Security for GreenCommute closed-pilot tables

alter table public.profiles enable row level security;
alter table public.rides enable row level security;
alter table public.ride_requests enable row level security;
alter table public.ratings enable row level security;

-- ---------------------------------------------------------------------------
-- Helper: current user is the driver of a ride
-- ---------------------------------------------------------------------------
create or replace function public.is_ride_driver(p_ride_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.rides r
    where r.id = p_ride_id
      and r.driver_id = auth.uid()
  );
$$;

create or replace function public.is_active_account(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and p.account_status = 'active'
  );
$$;

revoke all on function public.is_ride_driver(uuid) from public;
revoke all on function public.is_active_account(uuid) from public;
grant execute on function public.is_ride_driver(uuid) to authenticated;
grant execute on function public.is_active_account(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- PROFILES
-- Users can read/update only their own profile.
-- Public browsing uses public_profiles view (no verification/private fields).
-- No insert from clients (created by auth trigger). No delete from clients.
-- ---------------------------------------------------------------------------
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Prevent clients from self-elevating protected profile fields
create or replace function public.protect_profile_private_fields()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'authenticated' then
    new.verification_status := old.verification_status;
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;
    new.account_status := old.account_status;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_private_fields
  before update on public.profiles
  for each row
  execute function public.protect_profile_private_fields();

-- ---------------------------------------------------------------------------
-- RIDES
-- Authenticated users can browse active rides from active drivers.
-- Drivers create/update/cancel only their own rides.
-- ---------------------------------------------------------------------------
create policy rides_select_eligible
  on public.rides
  for select
  to authenticated
  using (
    -- Own rides (any status)
    driver_id = auth.uid()
    -- Or active rides offered by active pilot drivers
    or (
      status = 'active'
      and exists (
        select 1
        from public.profiles p
        where p.id = rides.driver_id
          and p.account_status = 'active'
      )
    )
    -- Or rides the user requested (any status) for history
    or exists (
      select 1
      from public.ride_requests rr
      where rr.ride_id = rides.id
        and rr.rider_id = auth.uid()
    )
  );

create policy rides_insert_own
  on public.rides
  for insert
  to authenticated
  with check (
    driver_id = auth.uid()
    and public.is_active_account(auth.uid())
    and status = 'active'
  );

create policy rides_update_own
  on public.rides
  for update
  to authenticated
  using (driver_id = auth.uid())
  with check (
    driver_id = auth.uid()
    -- Drivers may cancel or complete; cannot reassign driver
  );

create policy rides_delete_own
  on public.rides
  for delete
  to authenticated
  using (driver_id = auth.uid() and status in ('cancelled', 'active'));

-- ---------------------------------------------------------------------------
-- RIDE REQUESTS
-- Riders create/cancel own requests.
-- Drivers accept/reject requests on their rides.
-- ---------------------------------------------------------------------------
create policy ride_requests_select_participants
  on public.ride_requests
  for select
  to authenticated
  using (
    rider_id = auth.uid()
    or public.is_ride_driver(ride_id)
  );

create policy ride_requests_insert_own
  on public.ride_requests
  for insert
  to authenticated
  with check (
    rider_id = auth.uid()
    and status = 'pending'
    and public.is_active_account(auth.uid())
  );

create policy ride_requests_update_rider_cancel
  on public.ride_requests
  for update
  to authenticated
  using (rider_id = auth.uid())
  with check (
    rider_id = auth.uid()
    and status = 'cancelled'
  );

create policy ride_requests_update_driver_decision
  on public.ride_requests
  for update
  to authenticated
  using (public.is_ride_driver(ride_id))
  with check (
    public.is_ride_driver(ride_id)
    and status in ('accepted', 'rejected')
  );

-- ---------------------------------------------------------------------------
-- RATINGS
-- Insert only as self (rater), after completion (enforced by trigger).
-- Users cannot change another user's ratings.
-- Select limited to participants of the ride.
-- ---------------------------------------------------------------------------
create policy ratings_select_participants
  on public.ratings
  for select
  to authenticated
  using (
    rater_id = auth.uid()
    or ratee_id = auth.uid()
    or public.is_ride_driver(ride_id)
    or exists (
      select 1
      from public.ride_requests rr
      where rr.ride_id = ratings.ride_id
        and rr.rider_id = auth.uid()
        and rr.status = 'accepted'
    )
  );

create policy ratings_insert_own
  on public.ratings
  for insert
  to authenticated
  with check (
    rater_id = auth.uid()
    and rater_id <> ratee_id
  );

-- No update/delete policies → clients cannot mutate or remove ratings
