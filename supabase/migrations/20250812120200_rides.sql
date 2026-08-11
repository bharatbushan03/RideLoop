-- Rides offered by drivers in the closed pilot

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles (id) on delete cascade,
  start_lat double precision not null,
  start_lng double precision not null,
  start_label text not null,
  end_lat double precision not null,
  end_lng double precision not null,
  end_label text not null,
  departure_time timestamptz not null,
  seats_available integer not null
    constraint rides_seats_available_nonnegative check (seats_available >= 0),
  price_per_km numeric(10, 2),
  is_free boolean not null default false,
  status public.ride_status not null default 'active',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint rides_lat_range check (
    start_lat between -90 and 90
    and end_lat between -90 and 90
  ),
  constraint rides_lng_range check (
    start_lng between -180 and 180
    and end_lng between -180 and 180
  ),
  constraint rides_labels_nonempty check (
    length(trim(start_label)) > 0
    and length(trim(end_label)) > 0
  ),
  constraint rides_price_nonnegative check (
    price_per_km is null or price_per_km >= 0
  ),
  constraint rides_free_xor_price check (
    (is_free = true and price_per_km is null)
    or (is_free = false)
  )
);

comment on table public.rides is
  'Driver-offered corridor trips. Matching engine is out of scope for this schema milestone.';

create index rides_driver_id_idx on public.rides (driver_id);
create index rides_status_idx on public.rides (status);
create index rides_departure_time_idx on public.rides (departure_time);
create index rides_active_departure_idx
  on public.rides (departure_time)
  where status = 'active';
create index rides_start_geo_idx on public.rides (start_lat, start_lng);
create index rides_end_geo_idx on public.rides (end_lat, end_lng);

create trigger rides_set_updated_at
  before update on public.rides
  for each row
  execute function public.set_updated_at();

-- Drivers must have an active account to publish rides
create or replace function public.enforce_ride_driver_active()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  driver_account public.account_status;
begin
  select account_status into driver_account
  from public.profiles
  where id = new.driver_id;

  if driver_account is distinct from 'active' then
    raise exception 'Only active pilot accounts can create or keep rides active'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger rides_enforce_driver_active
  before insert or update of driver_id, status on public.rides
  for each row
  when (new.status = 'active')
  execute function public.enforce_ride_driver_active();
