-- Keep the deployed ride-search RPC aligned with the core rides table.
-- Earlier migrations defined incompatible return shapes and referenced optional
-- cost-analysis columns that may not exist in hosted projects.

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
  text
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
  p_sort text default 'departure'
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
  created_at timestamptz,
  updated_at timestamptz,
  match_start_km double precision,
  match_end_km double precision,
  match_score double precision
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
    r.created_at,
    r.updated_at,
    public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng),
    public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng),
    least(
      public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng)
        / nullif(p_start_radius_km, 0),
      public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng)
        / nullif(p_end_radius_km, 0)
    )
  from public.rides r
  left join public.public_profiles pp on pp.id = r.driver_id
  where r.status = 'active'
    and r.seats_available >= 1
    and r.departure_time >= p_departure_from
    and (p_departure_to is null or r.departure_time <= p_departure_to)
    and public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng) <= p_start_radius_km
    and public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng) <= p_end_radius_km
    and (not p_verified_driver_only or pp.identity_verified = true)
    and (auth.uid() is null or not public.is_blocked(auth.uid(), r.driver_id))
  order by
    case when v_sort = 'rating' then pp.rating_avg end desc nulls last,
    case
      when v_sort = 'route' then greatest(
        public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng)
          / nullif(p_start_radius_km, 0),
        public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng)
          / nullif(p_end_radius_km, 0)
      )
      when v_sort = 'price' then case
        when r.is_free then 0
        else coalesce(r.price_per_km, 0)::double precision
      end
      else extract(epoch from r.departure_time)
    end asc nulls last,
    r.departure_time asc
  limit 200;
end;
$$;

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
  text
) to authenticated, anon;
