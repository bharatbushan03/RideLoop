-- Update search_rides function to support MIET-centered direction filtering
-- This ensures TO MIET rides only match TO MIET searches and FROM MIET rides only match FROM MIET searches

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
  p_direction ride_direction default null
)
returns table (
  id uuid,
  driver_id uuid,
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
  direction ride_direction,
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
  select
    r.id,
    r.driver_id,
    r.start_lat,
    r.start_lng,
    r.start_label,
    r.end_lat,
    r.end_lng,
    r.end_label,
    r.departure_time,
    r.seats_available,
    r.price_per_km,
    r.is_free,
    r.status,
    r.direction,
    r.created_at,
    r.updated_at,
    case
      when p_start_lat is null or p_start_lng is null then null
      else public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng)
    end as match_start_km,
    case
      when p_end_lat is null or p_end_lng is null then null
      else public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng)
    end as match_end_km,
    least(
      case
        when p_start_lat is null or p_start_lng is null then 0.0
        else public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng)
          / nullif(p_start_radius_km, 0)
      end,
      case
        when p_end_lat is null or p_end_lng is null then 0.0
        else public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng)
          / nullif(p_end_radius_km, 0)
      end
    ) as match_score,
    r.cost_per_km,
    r.estimated_revenue,
    r.vehicle_make,
    r.vehicle_model,
    r.vehicle_plate,
    r.avg_distance_km,
    r.efficiency_score,
    r.distance_routing_method,
    r.duration_seconds,
    r.rating_multiplier
  from public.rides r
  left join public.public_profiles pp on pp.id = r.driver_id
  where r.status = 'active'
    and r.seats_available >= 1
    and r.departure_time >= p_departure_from
    and (p_departure_to is null or r.departure_time <= p_departure_to)
    and (p_direction is null or r.direction = p_direction)
    and (
      p_start_lat is null or p_start_lng is null
      or public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng) <= p_start_radius_km
    )
    and (
      p_end_lat is null or p_end_lng is null
      or public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng) <= p_end_radius_km
    )
    and (not p_verified_driver_only or pp.identity_verified = true)
  order by
    case when v_sort = 'rating' then 0 else 1 end,
    case when v_sort = 'rating' then pp.rating_avg end desc nulls last,
    case when v_sort = 'rating' then pp.rating_count end desc nulls last,
    case
      when v_sort = 'departure' then extract(epoch from r.departure_time)
      when v_sort = 'route' then match_score
      when v_sort = 'price'
        then case when r.is_free then 0.0 else coalesce(r.price_per_km, 0)::double precision end
      else extract(epoch from r.departure_time)
    end asc nulls last,
    r.departure_time asc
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
  ride_direction
) is
  'Active rides within radius of start/destination and inside the departure window. '
  'Match km are straight-line approximations, not navigation. Driver contact fields are never returned. '
  'p_direction filters by MIET-centered direction (to_miet/from_miet). '
  'Sorts: departure (default) | route (closest match) | price (free first, then per-km) | rating (highest first).';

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
  ride_direction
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
  ride_direction
) to authenticated;
