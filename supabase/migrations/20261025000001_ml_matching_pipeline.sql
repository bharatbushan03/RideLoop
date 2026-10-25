-- ML-assisted matching pipeline support.
--
-- The database remains responsible for tenant-safe candidate generation and
-- hard eligibility. The API applies the explainable feature model and the
-- optional learned ranker after this RPC returns candidates.

-- Older versions of search_rides omitted organization_id from the return
-- record. That made the API's tenant hard-filter reject every candidate after
-- ranking, even though the RPC itself had already scoped the rows correctly.
drop function if exists public.search_rides(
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
  ride_direction,
  boolean
);

drop function if exists public.search_rides(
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
  ride_direction
);

create function public.search_rides(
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
      and (
        not p_organization_filter
        or r.organization_id = (
          select p.organization_id from public.profiles p where p.id = auth.uid()
        )
      )
      and public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng) <= p_start_radius_km
      and public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng) <= p_end_radius_km
      and (not p_verified_driver_only or pp.identity_verified = true)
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
    s.vehicle_make,
    s.vehicle_model,
    s.vehicle_plate,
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
  ride_direction,
  boolean
) is
  'Tenant-safe candidate generation for the hybrid ML ride matcher. Returns both endpoint distances and organization_id; the API applies feature scoring and learned ranking after hard eligibility.';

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
  ride_direction,
  boolean
) from public;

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
  ride_direction,
  boolean
) to authenticated;

create index if not exists matching_outcomes_training_idx
  on public.matching_outcomes (organization_id, created_at desc, id);

create index if not exists matching_feedback_training_idx
  on public.matching_feedback (organization_id, outcome_id, label, created_at desc);

create index if not exists reliability_events_matching_idx
  on public.reliability_events (organization_id, user_id, event_type, verified);

notify pgrst, 'reload schema';
