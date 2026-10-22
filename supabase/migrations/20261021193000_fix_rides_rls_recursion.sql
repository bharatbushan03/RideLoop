-- rides SELECT policies read ride_requests, and ride_requests/ratings
-- SELECT policies read rides. Postgres raises
-- "infinite recursion detected in policy for relation rides".
-- These helpers read the other table as the owner, so RLS is not re-entered.

create or replace function public.is_ride_rider(p_ride_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.ride_requests rr
    where rr.ride_id = p_ride_id
      and rr.rider_id = auth.uid()
  );
$$;

create or replace function public.is_accepted_ride_rider(p_ride_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.ride_requests rr
    where rr.ride_id = p_ride_id
      and rr.rider_id = auth.uid()
      and rr.status = 'accepted'
  );
$$;

create or replace function public.user_in_ride_org(p_ride_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.rides r
    join public.profiles p on p.id = auth.uid()
    where r.id = p_ride_id
      and p.organization_id is not null
      and r.organization_id = p.organization_id
  );
$$;

revoke all on function public.is_ride_rider(uuid) from public;
revoke all on function public.is_accepted_ride_rider(uuid) from public;
revoke all on function public.user_in_ride_org(uuid) from public;
grant execute on function public.is_ride_rider(uuid) to authenticated;
grant execute on function public.is_accepted_ride_rider(uuid) to authenticated;
grant execute on function public.user_in_ride_org(uuid) to authenticated;

drop policy if exists rides_select_eligible on public.rides;
create policy rides_select_eligible
  on public.rides
  for select
  to authenticated
  using (
    driver_id = auth.uid()
    or (
      status = 'active'
      and public.is_active_account(driver_id)
    )
    or public.is_ride_rider(id)
  );

drop policy if exists rides_select_org on public.rides;
create policy rides_select_org
  on public.rides
  for select
  to authenticated
  using (
    driver_id = auth.uid()
    or organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = auth.uid()
    )
    or public.is_ride_rider(id)
  );

drop policy if exists ride_requests_select_org on public.ride_requests;
create policy ride_requests_select_org
  on public.ride_requests
  for select
  to authenticated
  using (
    rider_id = auth.uid()
    or public.is_ride_driver(ride_id)
    or public.user_in_ride_org(ride_id)
  );

drop policy if exists ratings_select_participants on public.ratings;
create policy ratings_select_participants
  on public.ratings
  for select
  to authenticated
  using (
    rater_id = auth.uid()
    or ratee_id = auth.uid()
    or public.is_ride_driver(ride_id)
    or public.is_accepted_ride_rider(ride_id)
  );

drop policy if exists ratings_select_org on public.ratings;
create policy ratings_select_org
  on public.ratings
  for select
  to authenticated
  using (
    rater_id = auth.uid()
    or ratee_id = auth.uid()
    or public.is_ride_driver(ride_id)
    or public.user_in_ride_org(ride_id)
  );
