-- Road potholes seen by the driver camera during a live ride.
-- Append-only: the driver inserts a point, and ride participants can read it.
-- A second report of the same spot on the same ride is rejected.

create table public.road_potholes (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  detected_by uuid not null references public.profiles (id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  heading_deg double precision,
  confidence double precision not null,
  frame_x double precision not null,
  frame_y double precision not null,
  frame_width double precision not null,
  frame_height double precision not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint road_potholes_latitude_range check (latitude between -90 and 90),
  constraint road_potholes_longitude_range check (longitude between -180 and 180),
  constraint road_potholes_heading_range check (
    heading_deg is null or (heading_deg >= 0 and heading_deg < 360)
  ),
  constraint road_potholes_confidence_range check (confidence >= 0 and confidence <= 1),
  constraint road_potholes_frame_range check (
    frame_x >= 0 and frame_x <= 1
    and frame_y >= 0 and frame_y <= 1
    and frame_width > 0 and frame_width <= 1
    and frame_height > 0 and frame_height <= 1
    and frame_x + frame_width <= 1.02
    and frame_y + frame_height <= 1.02
  )
);

comment on table public.road_potholes is
  'Pothole locations saved from the driver back camera during an in-progress ride. Coordinates are visible to that ride''s driver and accepted riders.';

create index road_potholes_ride_created_idx
  on public.road_potholes (ride_id, created_at desc);

alter table public.road_potholes enable row level security;

create policy road_potholes_select_participant
  on public.road_potholes
  for select
  to authenticated
  using (
    public.is_pilot_admin()
    or exists (
      select 1
      from public.rides r
      where r.id = ride_id
        and (
          r.driver_id = auth.uid()
          or public.is_accepted_ride_rider(r.id)
        )
    )
  );

create policy road_potholes_insert_driver
  on public.road_potholes
  for insert
  to authenticated
  with check (
    detected_by = auth.uid()
    and public.is_ride_driver(ride_id)
    and exists (
      select 1
      from public.rides r
      where r.id = ride_id
        and r.driver_id = auth.uid()
        and r.status::text = 'in_progress'
    )
  );

grant select, insert on public.road_potholes to authenticated;
grant all on public.road_potholes to service_role;

revoke all on public.road_potholes from anon;

create or replace function public.road_potholes_reject_nearby()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  nearby boolean;
begin
  select exists (
    select 1
    from public.road_potholes existing
    where existing.ride_id = new.ride_id
      and existing.created_at > timezone('utc', now()) - interval '12 hours'
      and (
        6371000 * 2 * asin(least(1::double precision, sqrt(
          power(sin(radians(existing.latitude - new.latitude) / 2), 2)
          + cos(radians(new.latitude)) * cos(radians(existing.latitude))
            * power(sin(radians(existing.longitude - new.longitude) / 2), 2)
        )))
      ) < 25
  )
  into nearby;

  if nearby then
    raise exception 'pothole_already_reported' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.road_potholes_reject_nearby() is
  'Rejects a pothole insert when the same ride already saved one within 25 meters in the last 12 hours.';

revoke all on function public.road_potholes_reject_nearby() from public, anon;
grant execute on function public.road_potholes_reject_nearby() to authenticated;

create trigger road_potholes_reject_nearby
  before insert on public.road_potholes
  for each row
  execute function public.road_potholes_reject_nearby();

do $$
begin
  begin
    alter publication supabase_realtime add table public.road_potholes;
  exception
    when duplicate_object or undefined_object then null;
  end;
end;
$$;
