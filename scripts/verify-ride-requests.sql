-- GreenCommute: ride request flow verification script.
--
-- Asserts the request_ride / respond_ride_request RPCs enforce every rule:
--   * authenticated caller (auth context simulated via request.jwt.claim.sub)
--   * rider cannot request their own ride
--   * ride must be active
--   * seats must be available at request time and at accept time
--   * no duplicate active request for the same ride (unique index + friendly error)
--   * request starts as pending
--   * only the driver can accept/reject
--   * accept reserves one seat atomically; two accepts cannot consume the
--     final seat (row-locked trigger check)
--   * rejected/duplicate responses fail
--   * riders/drivers get in-app notifications
--   * notifications never expose phone / email
--
-- Prerequisites: local Supabase running with seed data (`supabase db reset`).
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-ride-requests.sql
--
-- Expected output: "OK: all ride request rules enforced." then ROLLBACK.
-- Any failure raises an exception and marks the run as failed.

begin;

-- ---------------------------------------------------------------------------
-- 1. Harness: simulate the authenticated caller by setting the JWT claims
--    that auth.uid() reads. Toggle between rider and driver as needed.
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
  exception when check_violation or foreign_key_violation or insufficient_privilege or unique_violation then
    null;
  end;
end $$;

do $$
declare
  v_driver uuid := '11111111-1111-1111-1111-111111111111'; -- Dana Driver (verified, active)
  v_rider uuid := '22222222-2222-2222-2222-222222222222';  -- Riley Rider (active)
  v_both uuid := '33333333-3333-3333-3333-333333333333';   -- Alex Both (verified, active)
  v_seed_ride uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; -- seed active ride (3 seats)
  v_new_ride uuid;
  v_req uuid;
  v_seats integer;
  v_count integer;
  v_status public.ride_request_status;
  v_leaked text;
begin
  -- 2. Privacy: app_notifications must never carry contact columns
  select string_agg(column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'app_notifications'
    and column_name in ('phone', 'email');

  if v_leaked is not null then
    raise exception 'FAIL: app_notifications leaks %', v_leaked;
  end if;

  -- 2b. This script predates driver verification; publish-gate inserts rides for
  -- incomplete drivers (Riley) on purpose. Suspend the requirement for the run
  -- (the whole script rolls back, so this never persists).
  perform _set_auth(v_driver);
  perform public.admin_set_pilot_config('REQUIRE_DRIVER_VERIFICATION', 'false'::jsonb);

  -- 3. Riley requests a seat on the seed ride -> pending + driver notification
  perform _set_auth(v_rider);
  select (public.request_ride(v_seed_ride)).id into v_req;

  select status into v_status from public.ride_requests where id = v_req;
  if v_status <> 'pending' then
    raise exception 'FAIL: request should start as pending, got %', v_status;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_driver and type = 'request_received' and ride_id = v_seed_ride;
  if v_count <> 1 then
    raise exception 'FAIL: driver should have exactly 1 request_received notification, got %', v_count;
  end if;

  -- 4. Duplicate active request for the same ride is rejected
  perform _expect_violation('duplicate request', format('select public.request_ride(%L)', v_seed_ride));

  -- 5. Rider cannot request their own ride
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_rider, 32.7266, 74.857, 'Jammu', 34.0837, 74.7973, 'Srinagar',
    timezone('utc', now()) + interval '1 day', 2, true, 'active'
  )
  returning id into v_new_ride;

  perform _expect_violation('own ride', format('select public.request_ride(%L)', v_new_ride));

  -- 6. Requests only for active rides
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_driver, 32.7266, 74.857, 'Jammu', 34.0837, 74.7973, 'Srinagar',
    timezone('utc', now()) + interval '1 day', 2, true, 'active'
  )
  returning id into v_new_ride;

  update public.rides set status = 'cancelled' where id = v_new_ride;

  perform _expect_violation('cancelled ride', format('select public.request_ride(%L)', v_new_ride));

  -- 7. Requesting a full ride is rejected (accept consumes the seat first)
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_driver, 32.7266, 74.857, 'Jammu', 34.0837, 74.7973, 'Srinagar',
    timezone('utc', now()) + interval '1 day', 1, true, 'active'
  )
  returning id into v_new_ride;

  select (public.request_ride(v_new_ride)).id into v_req; -- Riley requests
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');   -- Dana accepts -> seats 0
  perform _set_auth(v_both);
  perform _expect_violation('full ride request', format('select public.request_ride(%L)', v_new_ride));

  -- 8. Only the driver can respond
  perform _set_auth(v_rider);
  perform _expect_violation(
    'non-driver respond',
    format('select public.respond_ride_request(%L, ''accepted'')', v_req)
  );

  -- 9. Invalid decisions are rejected
  perform _set_auth(v_driver);
  perform _expect_violation(
    'invalid decision',
    format('select public.respond_ride_request(%L, ''maybe'')', v_req)
  );

  -- 10. Accept reserves a seat, updates status, and notifies the rider
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_driver, 32.7266, 74.857, 'Jammu', 34.0837, 74.7973, 'Srinagar',
    timezone('utc', now()) + interval '1 day', 2, true, 'active'
  )
  returning id into v_new_ride;

  perform _set_auth(v_both);
  select (public.request_ride(v_new_ride)).id into v_req; -- Alex requests
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');

  select seats_available into v_seats from public.rides where id = v_new_ride;
  if v_seats <> 1 then
    raise exception 'FAIL: accept should consume a seat (expected 1, got %)', v_seats;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_both and type = 'request_accepted' and ride_id = v_new_ride;
  if v_count <> 1 then
    raise exception 'FAIL: rider should have 1 request_accepted notification, got %', v_count;
  end if;

  -- 11. A request cannot be handled twice
  perform _expect_violation(
    'double response',
    format('select public.respond_ride_request(%L, ''rejected'')', v_req)
  );

  -- 12. Reject updates status, keeps the seat, and notifies the rider
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_driver, 32.7266, 74.857, 'Jammu', 34.0837, 74.7973, 'Srinagar',
    timezone('utc', now()) + interval '1 day', 2, true, 'active'
  )
  returning id into v_new_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_new_ride)).id into v_req; -- Riley requests
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'rejected');

  select status into v_status from public.ride_requests where id = v_req;
  if v_status <> 'rejected' then
    raise exception 'FAIL: reject should set status to rejected, got %', v_status;
  end if;

  select seats_available into v_seats from public.rides where id = v_new_ride;
  if v_seats <> 2 then
    raise exception 'FAIL: reject must not change seats (expected 2, got %)', v_seats;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'request_rejected' and ride_id = v_new_ride;
  if v_count <> 1 then
    raise exception 'FAIL: rider should have 1 request_rejected notification, got %', v_count;
  end if;

  -- 13. Race condition: two pending requests, one seat — only one accept wins
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label,
    departure_time, seats_available, is_free, status
  )
  values (
    v_driver, 32.7266, 74.857, 'Jammu', 34.0837, 74.7973, 'Srinagar',
    timezone('utc', now()) + interval '1 day', 1, true, 'active'
  )
  returning id into v_new_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_new_ride)).id into v_req; -- Riley requests
  perform _set_auth(v_both);
  perform public.request_ride(v_new_ride);                   -- Alex requests too

  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');    -- Riley wins the seat

  select seats_available into v_seats from public.rides where id = v_new_ride;
  if v_seats <> 0 then
    raise exception 'FAIL: final seat should be consumed (expected 0, got %)', v_seats;
  end if;

  select id into v_req
  from public.ride_requests
  where ride_id = v_new_ride and rider_id = v_both;

  perform _expect_violation(
    'final seat double-accept',
    format('select public.respond_ride_request(%L, ''accepted'')', v_req)
  );

  -- 14. Report collected failures
  if exists (select 1 from _check_failures) then
    raise exception 'FAIL: %', (select string_agg(msg, '; ' order by msg) from _check_failures);
  end if;

  raise notice 'OK: all ride request rules enforced.';
end $$;

rollback;
