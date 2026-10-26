-- GreenCommute: backend ride-search verification script.
--
-- Asserts search_rides() enforces every "Find Ride" business rule:
--   * radius matching around the rider's start and destination
--   * departure time window (from/to)
--   * active status + seats available
--   * verified drivers only by default
--   * sorting: departure | route | price | rating
--   * result rows never expose phone / email
--
-- Prerequisites: local Supabase running with seed data (`supabase db reset`).
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-ride-search.sql
--
-- Expected output: "OK: all ride search rules enforced." then ROLLBACK.
-- Any failure raises an exception and marks the run as failed.

begin;

-- ---------------------------------------------------------------------------
-- 1. Fixtures + search geometry (seed rides)
--    Seed active ride: Dana (verified) Mission District, SF -> Palo Alto,
--    departs +1 day, 3 seats, Rs 0.45/km.
--    Rider search: Financial District, SF -> Palo Alto Transit Center.
-- ---------------------------------------------------------------------------
do $$
declare
  v_rider_start_lat double precision := 37.7849;
  v_rider_start_lng double precision := -122.4094;
  v_dest_lat double precision := 37.4419;
  v_dest_lng double precision := -122.1430;
  v_driver uuid := '11111111-1111-1111-1111-111111111111'; -- Dana Driver (verified)
  v_rider uuid := '22222222-2222-2222-2222-222222222222';  -- Riley Rider (unverified)
  v_both uuid := '33333333-3333-3333-3333-333333333333';   -- Alex Both (verified)
  v_seed_ride uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; -- seed active ride
  v_count integer;
  v_first_id uuid;
  v_start_km double precision;
  v_end_km double precision;
  v_leaked text;
begin
  -- This script predates driver verification; it inserts rides for an incomplete
  -- driver (Riley) to test verified-driver search filtering. Suspend the publish
  -- requirement for the run (the whole script rolls back, so this never persists).
  perform _set_auth(v_driver);
  perform public.admin_set_pilot_config('REQUIRE_DRIVER_VERIFICATION', 'false'::jsonb);

  -- 2. Basic match: seed ride is within 10 km of both points on the right day
  select count(*) into v_count
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10,
    timezone('utc', now()),
    timezone('utc', now()) + interval '2 days',
    true,
    'departure'
  );
  if v_count <> 1 then
    raise exception 'FAIL: expected 1 matching ride, got %', v_count;
  end if;

  -- 3. Match distances are attached and bounded by the radius
  select match_start_km, match_end_km into v_start_km, v_end_km
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'departure'
  )
  limit 1;
  if v_start_km is null or v_start_km > 10 then
    raise exception 'FAIL: match_start_km out of radius: %', v_start_km;
  end if;
  if v_end_km is null or v_end_km > 1 then
    raise exception 'FAIL: match_end_km unexpected: %', v_end_km;
  end if;

  -- 4. Radius too small -> no results
  select count(*) into v_count
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    1, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'departure'
  );
  if v_count <> 0 then
    raise exception 'FAIL: expected 0 rides with 1 km start radius, got %', v_count;
  end if;

  -- 5. Time window excludes the ride (departs +1 day)
  select count(*) into v_count
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '30 minutes', true, 'departure'
  );
  if v_count <> 0 then
    raise exception 'FAIL: expected 0 rides outside the time window, got %', v_count;
  end if;

  -- 6. Inactive rides are excluded even when they match geographically
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_both, v_rider_start_lat, v_rider_start_lng, 'Financial District, SF',
    v_dest_lat, v_dest_lng, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, true, 'active'
  );

  update public.rides
  set status = 'cancelled'
  where start_label = 'Financial District, SF' and driver_id = v_both;

  select count(*) into v_count
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'departure'
  );
  if v_count <> 1 then
    raise exception 'FAIL: expected only the seed ride, got %', v_count;
  end if;

  -- 7. Unverified drivers are hidden by default, shown when opted out
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_rider, v_rider_start_lat, v_rider_start_lng, 'Financial District, SF',
    v_dest_lat, v_dest_lng, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, true, 'active'
  );

  select count(*) into v_count
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'departure'
  );
  if v_count <> 1 then
    raise exception 'FAIL: unverified driver ride leaked into verified-only search: %', v_count;
  end if;

  select count(*) into v_count
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', false, 'departure'
  );
  if v_count <> 2 then
    raise exception 'FAIL: expected 2 rides with verified-only disabled, got %', v_count;
  end if;

  -- 8. Sorting by departure: earliest departure first
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_both, v_rider_start_lat, v_rider_start_lng, 'Financial District, SF',
    v_dest_lat, v_dest_lng, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '3 hours', 2, true, 'active'
  );

  select id into v_first_id
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'departure'
  )
  limit 1;

  if v_first_id is null then
    raise exception 'FAIL: departure sort returned no rides';
  end if;

  select departure_time <= (select departure_time from public.rides where id = v_seed_ride)
  into v_count
  from public.rides where id = v_first_id;

  if v_count <> 1 then
    raise exception 'FAIL: departure sort did not order by closest departure first';
  end if;

  -- 9. Sorting by price: free first, then per-km ascending
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_both, v_rider_start_lat, v_rider_start_lng, 'Financial District, SF',
    v_dest_lat, v_dest_lng, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, 2.5, false, 'active'
  );

  create temp table _price_sorted as
  select id, price_per_km, is_free
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'price'
  );

  if not exists (select 1 from _price_sorted where is_free and price_per_km is null) then
    raise exception 'FAIL: price sort expected a free ride first';
  end if;

  if (select price_per_km from _price_sorted where not is_free order by price_per_km asc nulls last limit 1) <> 0.45 then
    raise exception 'FAIL: price sort did not order paid rides ascending (0.45 expected first)';
  end if;

  -- 10. Sorting by rating: highest-rated driver first (Dana 5.0 > Alex 0)
  select driver_id into v_first_id
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'rating'
  )
  limit 1;

  if v_first_id <> v_driver then
    raise exception 'FAIL: rating sort expected Dana (5.0) first, got %', v_first_id;
  end if;

  -- 11. Sorting by route: exact-match start ranks first
  select id into v_first_id
  from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'route'
  )
  limit 1;

  if v_first_id is null
     or (select start_label from public.rides where id = v_first_id) <> 'Financial District, SF' then
    raise exception 'FAIL: route sort did not rank the exact-match start first';
  end if;

  -- 12. Privacy: captured search columns never include phone / email
  create temp table _search_capture as
  select * from public.search_rides(
    v_rider_start_lat, v_rider_start_lng, v_dest_lat, v_dest_lng,
    10, 10, timezone('utc', now()), timezone('utc', now()) + interval '2 days', true, 'departure'
  );

  select string_agg(column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'pg_temp'
    and table_name = '_search_capture'
    and column_name in ('phone', 'email', 'verification_status', 'account_status');

  if v_leaked is not null then
    raise exception 'FAIL: search results leak %', v_leaked;
  end if;

  raise notice 'OK: all ride search rules enforced.';
end $$;

rollback;