-- Every organization must have the default vehicle category required to publish rides.

create or replace function public.seed_organization_vehicle_category()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.vehicle_categories (
    organization_id,
    code,
    display_name,
    passenger_capacity,
    permitted,
    verification_requirements,
    safety_rules
  )
  values (
    new.id,
    'car',
    'Car',
    4,
    true,
    '{"driverVerification":true,"vehicleVerification":true,"insurance":true}'::jsonb,
    '{"helmetRequired":false}'::jsonb
  )
  on conflict (organization_id, code) do nothing;
  return new;
end;
$$;

drop trigger if exists organizations_seed_vehicle_category on public.organizations;
create trigger organizations_seed_vehicle_category
  after insert on public.organizations
  for each row execute function public.seed_organization_vehicle_category();

insert into public.vehicle_categories (
  organization_id,
  code,
  display_name,
  passenger_capacity,
  permitted,
  verification_requirements,
  safety_rules
)
select
  o.id,
  'car',
  'Car',
  4,
  true,
  '{"driverVerification":true,"vehicleVerification":true,"insurance":true}'::jsonb,
  '{"helmetRequired":false}'::jsonb
from public.organizations o
on conflict (organization_id, code) do nothing;
