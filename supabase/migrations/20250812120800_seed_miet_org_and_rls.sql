-- RideLoop: Seed MIET as first organization and set organization_id on existing data
-- Timestamp: 20250812120800

--
-- Create the MIET organization in the master DB
--
insert into public.organizations (name, status, transport_hub, transport_hub_lat, transport_hub_lng, config)
values (
  'MIET College',
  'active',
  'MIET College',
  32.7273,
  74.8570,
  '{"transport_mode": "carpool", "max_seats_per_ride": 4, "pricing_model": "per_km"}'::jsonb
)
on conflict (name) do nothing;

--
-- Set organization_id on existing profiles based on their email domain or existing data
-- For seed data: driver -> MIET, rider -> MIET, both -> MIET
--
update public.profiles
set organization_id = (
  select id from public.organizations where name = 'MIET College'
)
where organization_id is null;

--
-- Set organization_id on existing rides based on driver organization
--
update public.rides
set organization_id = (
  select organization_id from public.profiles where id = rides.driver_id
)
where organization_id is null;

--
-- Update the search_rides RPC to add organization filtering
-- This ensures rides are only searched within the user's organization
--
drop function if public.search_rides(...) cascade;
create or replace function public.search_rides(
  p_start_lat number,
  p_start_lng number,
  p_end_lat number,
  p_end_lng number,
  p_start_radius_km number,
  p_end_radius_km number,
  p_departure_from string,
  p_departure_to string,
  p_verified_driver_only boolean,
  p_sort string,
  p_organization_filter boolean default true
)
returns ...
language sql
stable
set search_path = public
as $$
  -- Base query with organization filtering
  select
    r.*,
    -- ... existing select fields
  from public.rides r
  where
    -- Organization scoping: only rides from user's organization
    (p_organization_filter is false
      or r.organization_id = (
        select organization_id from public.profiles where id = auth.uid()
      )
    )
    -- Existing filters
    and r.status = 'active'
    and r.start_lat between p_start_lat - p_start_radius_km/111.0 and p_start_lat + p_start_radius_km/111.0
    and r.start_lng between p_start_lng - p_start_radius_km/111.0 and p_start_lng + p_start_radius_km/111.0
    -- ... rest of existing conditions
$$;

--
-- Update the is_ride_driver function to also check organization context if needed
--
drop function if public.is_ride_driver cascade;
create or replace function public.is_ride_driver(p_ride_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.rides r
    where r.id = p_ride_id
      and r.driver_id = auth.uid()
  );
$$;

--
-- Grant permissions
--
grant execute on function public.validate_ride_request to authenticated;
grant execute on function public.validate_rating to authenticated;
grant execute on function public.log_organization_event to authenticated;