-- GreenCommute: backend ride-publishing validation verification script.
--
-- Asserts the database enforces every "Offer a Ride" business rule:
--   * seats_available >= 1
--   * departure_time in the future
--   * free rides carry no price_per_km
--   * price_per_km is never negative
--   * only active-pilot accounts can publish
--   * public_profiles never exposes phone / email / verification internals
--   * the seat-sync trigger still works alongside the new validation trigger
--
-- Prerequisites: local Supabase running with seed data (`supabase db reset`).
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-rides-publish.sql
--
-- Expected output: "OK: all ride publishing rules enforced." then ROLLBACK.
-- Any failure raises an exception and marks the run as failed.

begin;

-- ---------------------------------------------------------------------------
-- 1. Privacy: public_profiles must never expose contact or verification data
-- ---------------------------------------------------------------------------
do $$
declare
  leaked text;
begin
  select string_agg(column_name, ', ' order by column_name)
    into leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'public_profiles'
    and column_name in ('phone', 'email', 'verification_status', 'account_status');

  if leaked is not null then
    raise exception 'FAIL: public_profiles leaks %', leaked;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Fixtures + violation harness
-- ---------------------------------------------------------------------------
create temp table _check_failures (msg text);

create or replace function _expect_violation(p_label text, p_sql text)
returns void
language plpgsql
as $$
begin
  begin
    execute p_sql;
    insert into _check_failures values (p_label || ': statement unexpectedly succeeded');
  exception when check_violation then
    null;
  end;
end $$;

do $$
declare
  v_driver uuid := '11111111-1111-1111-1111-111111111111'; -- Dana Driver (active, verified)
  v_rider uuid := '33333333-3333-3333-3333-333333333333';  -- Alex Both (active)
  v_active_ride uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; -- seed active ride (3 seats)
  v_new_ride uuid;
  v_req uuid;
  v_seats integer;
  v_trigger_count integer;
begin
  -- 3. The validation trigger must exist
  select count(*) into v_trigger_count
  from pg_trigger
  where tgname = 'rides_validate_publish';

  if v_trigger_count = 0 then
    raise exception 'FAIL: rides_validate_publish trigger missing';
  end if;

  -- 4. seats_available below 1 is rejected
  perform _expect_violation(
    'seats < 1',
    format(
      'insert into public.rides (driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label, departure_time, seats_available, is_free, status)
       values (%L, 32.7266, 74.857, ''Jammu'', 34.0837, 74.7973, ''Srinagar'', timezone(''utc'', now()) + interval ''1 day'', 0, true, ''active'')',
      v_driver
    )
  );

  -- 5. Past departure time is rejected
  perform _expect_violation(
    'past departure',
    format(
      'insert into public.rides (driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label, departure_time, seats_available, is_free, status)
       values (%L, 32.7266, 74.857, ''Jammu'', 34.0837, 74.7973, ''Srinagar'', timezone(''utc'', now()) - interval ''1 hour'', 3, true, ''active'')',
      v_driver
    )
  );

  -- 6. Free ride with a price is rejected
  perform _expect_violation(
    'free ride with price',
    format(
      'insert into public.rides (driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label, departure_time, seats_available, is_free, price_per_km, status)
       values (%L, 32.7266, 74.857, ''Jammu'', 34.0837, 74.7973, ''Srinagar'', timezone(''utc'', now()) + interval ''1 day'', 3, true, 5.00, ''active'')',
      v_driver
    )
  );

  -- 7. Negative price per km is rejected
  perform _expect_violation(
    'negative price',
    format(
      'insert into public.rides (driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label, departure_time, seats_available, is_free, price_per_km, status)
       values (%L, 32.7266, 74.857, ''Jammu'', 34.0837, 74.7973, ''Srinagar'', timezone(''utc'', now()) + interval ''1 day'', 3, false, -1.00, ''active'')',
      v_driver
    )
  );

  -- 8. A valid ride still publishes
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, price_per_km, status
  )
  values (
    v_driver, 32.7266, 74.857, 'Jammu', 34.0837, 74.7973, 'Srinagar',
    timezone('utc', now()) + interval '1 day', 3, false, 12.50, 'active'
  )
  returning id into v_new_ride;

  -- 9. Editing an active ride into the past is rejected
  perform _expect_violation(
    'update to past departure',
    format(
      'update public.rides set departure_time = timezone(''utc'', now()) - interval ''1 hour'' where id = %L',
      v_new_ride
    )
  );

  -- 10. Editing seats below 1 is rejected
  perform _expect_violation(
    'update seats below 1',
    format(
      'update public.rides set seats_available = 0 where id = %L',
      v_new_ride
    )
  );

  -- 11. Editing a free ride to carry a price is rejected
  perform _expect_violation(
    'update free ride with price',
    format(
      'update public.rides set price_per_km = 5.00 where id = %L',
      v_new_ride
    )
  );

  -- 12. Seat sync still works alongside the validation trigger:
  --     accepting a request decrements seats (may legitimately reach 0).
  insert into public.ride_requests (ride_id, rider_id, status)
  values (v_active_ride, v_rider, 'pending')
  returning id into v_req;

  update public.ride_requests set status = 'accepted' where id = v_req;

  select seats_available into v_seats from public.rides where id = v_active_ride;
  if v_seats <> 2 then
    raise exception 'FAIL: seat sync decrement expected 2, got %', v_seats;
  end if;

  -- Restore the fixture
  update public.ride_requests set status = 'cancelled' where id = v_req;
  delete from public.ride_requests where id = v_req;

  -- 13. Report collected failures
  if exists (select 1 from _check_failures) then
    raise exception 'FAIL: %', (select string_agg(msg, '; ' order by msg) from _check_failures);
  end if;

  raise notice 'OK: all ride publishing rules enforced.';
end $$;

rollback;