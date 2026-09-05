-- Add cost-related fields to track driver revenue and vehicle cost per km

alter table public.rides
add column if not exists cost_per_km numeric(10, 2),
add column if not exists estimated_revenue numeric(10, 2),
add column if not exists vehicle_make text,
add column if not exists vehicle_model text,
add column if not exists vehicle_plate text,
add column if not exists avg_distance_km numeric(10, 2),
add column if not exists efficiency_score numeric(3, 1),
add column if not exists distance_routing_method text default 'haversine',
add column if not exists duration_seconds integer,
add column if not exists rating_multiplier numeric(3, 2);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.rides'::regclass
      and conname = 'rides_estimated_revenue_nonnegative'
  ) then
    alter table public.rides
      add constraint rides_estimated_revenue_nonnegative
      check (estimated_revenue is null or estimated_revenue >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.rides'::regclass
      and conname = 'rides_distance_routing_method_valid'
  ) then
    alter table public.rides
      add constraint rides_distance_routing_method_valid
      check (distance_routing_method in ('haversine', 'osrm', 'osrm_unavailable'));
  end if;
end;
$$;

comment on column public.rides.cost_per_km is 'Calculated cost per kilometer specifically for the driver, based on their vehicle type and historical performance';
comment on column public.rides.estimated_revenue is 'Estimated revenue the driver will earn for this trip';
comment on column public.rides.vehicle_make is 'Vehicle make collected from the driver''s profile for cost calculation';
comment on column public.rides.vehicle_model is 'Vehicle model collected from the driver''s profile for cost calculation';
comment on column public.rides.vehicle_plate is 'Vehicle plate collected from the driver''s profile for cost calculation';
comment on column public.rides.avg_distance_km is 'Average distance for this type of route based on similar rides';
comment on column public.rides.efficiency_score is 'Score (1-10) indicating how efficient the cost estimate is for the driver';
comment on column public.rides.distance_routing_method is 'Method used to calculate distance: haversine (straight-line), osrm (driving route), or osrm_unavailable';
comment on column public.rides.duration_seconds is 'Estimated trip duration in seconds';
comment on column public.rides.rating_multiplier is 'Multiplier based on driver''s rating to adjust cost per km';

create index if not exists rides_cost_per_km_idx on public.rides (cost_per_km);

create index if not exists rides_estimated_revenue_idx on public.rides (estimated_revenue);

create index if not exists rides_vehicle_info_idx on public.rides (vehicle_make, vehicle_model, vehicle_plate);

create index if not exists rides_efficiency_score_idx on public.rides (efficiency_score);

create index if not exists rides_routing_method_idx on public.rides (distance_routing_method);

create index if not exists rides_duration_idx on public.rides (duration_seconds);

create index if not exists rides_rating_multiplier_idx on public.rides (rating_multiplier);