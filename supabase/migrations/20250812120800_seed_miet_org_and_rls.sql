-- GreenCommute: Seed MIET as first organization and set organization_id on existing data
-- Timestamp: 20250812120800

--
-- Create the MIET organization in the master DB
--
insert into public.organizations (name, status, transport_hub, transport_hub_lat, transport_hub_lng, config)
select
  'MIET College',
  'active',
  'MIET College',
  32.7273,
  74.8570,
  '{"transport_mode": "carpool", "max_seats_per_ride": 4, "pricing_model": "per_km"}'::jsonb
where not exists (
  select 1 from public.organizations where name = 'MIET College'
);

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

-- Search and ride helper functions are defined by their dedicated migrations.

--
-- Grant permissions
--
grant execute on function public.validate_ride_request to authenticated;
grant execute on function public.validate_rating to authenticated;
grant execute on function public.log_organization_event to authenticated;