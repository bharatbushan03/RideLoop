-- Close confirmed access-control gaps without changing ride, booking, or review behavior
-- for the member who is supposed to perform them.
--
-- 1. Active rides were readable across organizations because rides_select_eligible
--    allowed every authenticated user to select every active ride. Organization
--    scope stays on rides_select_org.
-- 2. search_rides accepted p_organization_filter = false, so a member could ask
--    for every organization. The argument remains for older clients and is ignored.
-- 3. profiles_select_own_org matched every profile in every active organization,
--    which exposed email and phone across tenants. Members keep their own row.
--    Platform admins can read profiles. Organization admins can read their org.
-- 4. A member could change organization_id after joining, and a profile insert
--    could set account_status. Private fields stay under the existing trigger.
-- 5. Ride requests and ratings were readable by every member of the ride's
--    organization. Drivers still see requests on their rides. Riders still see
--    their own requests.
-- 6. Identity documents lived in a public storage bucket. The bucket is private.
--    Owners and platform admins can still read their objects through storage RLS.
--    The API issues short-lived signed URLs for reviewers.
-- 7. Vehicle review status is locked for signed-in members even when the session
--    role is not current_user. Admin review still sets greencommute.vehicle_review.

drop policy if exists rides_select_eligible on public.rides;

create or replace function public.search_rides(
  p_start_lat double precision,
  p_start_lng double precision,
  p_end_lat double precision,
  p_end_lng double precision,
  p_start_radius_km double precision default 10,
  p_end_radius_km double precision default 10,
  p_departure_from timestamptz default timezone('utc', now()),
  p_departure_to timestamptz default null,
  p_verified_driver_only boolean default true,
  p_sort text default 'departure',
  p_direction public.ride_direction default null,
  p_organization_filter boolean default true
)
returns table (
  id uuid,
  driver_id uuid,
  organization_id uuid,
  start_lat double precision,
  start_lng double precision,
  start_label text,
  end_lat double precision,
  end_lng double precision,
  end_label text,
  departure_time timestamptz,
  seats_available integer,
  price_per_km numeric,
  is_free boolean,
  status public.ride_status,
  direction public.ride_direction,
  created_at timestamptz,
  updated_at timestamptz,
  match_start_km double precision,
  match_end_km double precision,
  match_score double precision,
  cost_per_km numeric,
  estimated_revenue numeric,
  vehicle_make text,
  vehicle_model text,
  vehicle_plate text,
  avg_distance_km numeric,
  efficiency_score numeric,
  distance_routing_method text,
  duration_seconds integer,
  rating_multiplier numeric
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_sort text;
begin
  -- p_organization_filter and p_verified_driver_only stay in the signature so
  -- existing clients do not break. Organization scope is always applied.
  v_sort := lower(trim(p_sort));
  if v_sort not in ('departure', 'route', 'price', 'rating') then
    v_sort := 'departure';
  end if;

  return query
  with candidates as (
    select
      r.*,
      public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng) as start_distance,
      public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng) as end_distance
    from public.rides r
    left join public.public_profiles pp on pp.id = r.driver_id
    where r.status = 'active'
      and r.seats_available >= 1
      and r.departure_time >= p_departure_from
      and (p_departure_to is null or r.departure_time <= p_departure_to)
      and (p_direction is null or r.direction = p_direction)
      and r.organization_id = (
        select p.organization_id from public.profiles p where p.id = auth.uid()
      )
      and public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng) <= p_start_radius_km
      and public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng) <= p_end_radius_km
      and public.driver_verification_complete(r.driver_id)
      and (auth.uid() is null or not public.is_blocked(auth.uid(), r.driver_id))
  ),
  scored as (
    select
      c.*,
      (
        (c.start_distance / nullif(p_start_radius_km, 0))
        + (c.end_distance / nullif(p_end_radius_km, 0))
      ) / 2.0 as route_score
    from candidates c
  )
  select
    s.id,
    s.driver_id,
    s.organization_id,
    s.start_lat,
    s.start_lng,
    s.start_label,
    s.end_lat,
    s.end_lng,
    s.end_label,
    s.departure_time,
    s.seats_available,
    s.price_per_km,
    s.is_free,
    s.status,
    s.direction,
    s.created_at,
    s.updated_at,
    s.start_distance,
    s.end_distance,
    s.route_score,
    s.cost_per_km,
    s.estimated_revenue,
    null::text,
    null::text,
    null::text,
    s.avg_distance_km,
    s.efficiency_score,
    s.distance_routing_method,
    s.duration_seconds,
    s.rating_multiplier
  from scored s
  left join public.public_profiles pp on pp.id = s.driver_id
  order by
    case when v_sort = 'rating' then pp.rating_avg end desc nulls last,
    case
      when v_sort = 'route' then s.route_score
      when v_sort = 'price' then case
        when s.is_free then 0.0
        else coalesce(s.price_per_km, 0)::double precision
      end
      else extract(epoch from s.departure_time)
    end asc nulls last,
    s.departure_time asc,
    s.id asc
  limit 200;
end;
$$;

comment on function public.search_rides(
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  timestamptz,
  timestamptz,
  boolean,
  text,
  public.ride_direction,
  boolean
) is
  'Searches active rides in the caller organization. p_organization_filter is ignored. License plates are not returned.';

revoke all on function public.search_rides(
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  timestamptz,
  timestamptz,
  boolean,
  text,
  public.ride_direction,
  boolean
) from public, anon;

grant execute on function public.search_rides(
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  timestamptz,
  timestamptz,
  boolean,
  text,
  public.ride_direction,
  boolean
) to authenticated;

create or replace function public.current_organization_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.organization_id
  from public.profiles p
  where p.id = auth.uid()
$$;

revoke all on function public.current_organization_id() from public, anon;
grant execute on function public.current_organization_id() to authenticated;

drop policy if exists profiles_select_own_org on public.profiles;
drop policy if exists profiles_select_staff on public.profiles;
create policy profiles_select_staff
  on public.profiles
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      public.is_moderator()
      and organization_id is not null
      and organization_id = public.current_organization_id()
    )
  );

create or replace function public.protect_profile_private_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.role() = 'authenticated'
    and current_setting('greencommute.allow_profile_setup', true) is distinct from 'true'
    and current_setting('greencommute.sync_verification_status', true) is distinct from 'true' then
    if tg_op = 'INSERT' then
      new.verification_status := 'unverified';
      new.rating_avg := 0;
      new.rating_count := 0;
      new.account_status := 'invited';
    else
      new.verification_status := old.verification_status;
      new.rating_avg := old.rating_avg;
      new.rating_count := old.rating_count;
      new.account_status := old.account_status;
      if old.organization_id is not null
        and new.organization_id is distinct from old.organization_id
        and current_setting('greencommute.allow_org_assignment', true) is distinct from 'true' then
        new.organization_id := old.organization_id;
      end if;
    end if;
  end if;

  if tg_op = 'UPDATE'
    and auth.role() = 'authenticated'
    and old.organization_id is null
    and new.organization_id is not null
    and current_setting('greencommute.allow_org_assignment', true) is distinct from 'true'
    and not exists (
      select 1
      from public.organizations o
      where o.id = new.organization_id
        and o.status = 'active'
    ) then
    raise exception 'Active organization not found' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_private_fields on public.profiles;
create trigger profiles_protect_private_fields
  before insert or update on public.profiles
  for each row
  execute function public.protect_profile_private_fields();

drop policy if exists ride_requests_select_org on public.ride_requests;
create policy ride_requests_select_org
  on public.ride_requests
  for select
  to authenticated
  using (
    rider_id = auth.uid()
    or public.is_ride_driver(ride_id)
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
    or public.is_accepted_ride_rider(ride_id)
  );

revoke select on public.public_profiles from anon;

update storage.buckets
set public = false
where id = 'driver-documents';

drop policy if exists "driver_documents_select_own_or_admin" on storage.objects;
drop policy if exists "driver_documents_insert_own" on storage.objects;
drop policy if exists "driver_documents_update_own" on storage.objects;
drop policy if exists "driver_documents_delete_own" on storage.objects;

create policy "driver_documents_select_own_or_admin"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'driver-documents'
    and position('..' in name) = 0
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_pilot_admin(auth.uid())
    )
  );

create policy "driver_documents_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'driver-documents'
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "driver_documents_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'driver-documents'
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'driver-documents'
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "driver_documents_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'driver-documents'
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create or replace function public.protect_user_vehicle_review_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('greencommute.vehicle_review', true) = 'on'
    or auth.role() = 'service_role' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.verification_status := 'pending';
    new.verified_at := null;
  else
    new.verification_status := old.verification_status;
    new.verified_at := old.verified_at;
  end if;

  return new;
end;
$$;
