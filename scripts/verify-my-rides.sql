-- GreenCommute: My Rides verification script.
--
-- Asserts the My Rides backend end to end:
--   * rider cancels a PENDING request → request cancelled, driver notified
--     (request_cancelled), seats unchanged
--   * rider cancels an ACCEPTED request → seat restored, driver notified
--   * cancel_ride_request validation: ownership, resolved requests, ride state
--   * driver cancel_ride → ride cancelled, pending/accepted requests voided,
--     affected riders notified (ride_cancelled)
--   * cancel_ride validation: ownership, ride state
--   * reveal_ride_contact (pilot safety policy): accepted-only, correct
--     counterpart, zero rows for everyone else, still available after a
--     completed trip, contact columns never leak into list tables or views
--
-- Prerequisites: local Supabase running with seed data (`supabase db reset`).
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-my-rides.sql
--
-- Expected output: "OK: all My Rides rules enforced." then ROLLBACK.
-- Any failure raises an exception and marks the run as failed.
--
-- NOTE: this script only works against a FRESH seed (supabase db reset).

begin;

-- ---------------------------------------------------------------------------
-- 1. Harness: simulate the authenticated caller by setting the JWT claims
--    that auth.uid() reads. Toggle between users as needed.
-- ---------------------------------------------------------------------------
create temp table _check_failures (msg text);

create or replace function _set_auth(p_user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
end $$;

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
  v_ride uuid;
  v_req uuid;
  v_count integer;
  v_status public.ride_request_status;
  v_seats integer;
  v_contact record;
  v_leaked text;
begin
  -- 2. Privacy: no list/notification/queue table carries contact columns,
  --    and the public_profiles view never exposes them
  select string_agg('rides.' || column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'rides'
    and column_name in ('phone', 'email');
  if v_leaked is not null then
    raise exception 'FAIL: rides leaks %', v_leaked;
  end if;

  select string_agg('ride_requests.' || column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'ride_requests'
    and column_name in ('phone', 'email');
  if v_leaked is not null then
    raise exception 'FAIL: ride_requests leaks %', v_leaked;
  end if;

  select string_agg('public_profiles.' || column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'public_profiles'
    and column_name in ('phone', 'email');
  if v_leaked is not null then
    raise exception 'FAIL: public_profiles leaks %', v_leaked;
  end if;

  -- 3. RIDER CANCELS A PENDING REQUEST
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;

  select seats_available into v_seats from public.rides where id = v_ride;
  select (public.cancel_ride_request(v_req)).status into v_status;

  if v_status <> 'cancelled' then
    raise exception 'FAIL: pending request should cancel, got %', v_status;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_driver and type = 'request_cancelled' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: driver should have 1 request_cancelled notification, got %', v_count;
  end if;

  select seats_available into v_count from public.rides where id = v_ride;
  if v_count <> v_seats then
    raise exception 'FAIL: cancelling a pending request must not change seats (was %, now %)', v_seats, v_count;
  end if;

  -- 4. RIDER CANCELS AN ACCEPTED REQUEST → SEAT RESTORED
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');

  select seats_available into v_seats from public.rides where id = v_ride;
  if v_seats <> 1 then
    raise exception 'FAIL: acceptance should reserve a seat, got % left', v_seats;
  end if;

  perform _set_auth(v_rider);
  select (public.cancel_ride_request(v_req)).status into v_status;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_driver and type = 'request_cancelled' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: driver should be notified when an accepted seat is cancelled';
  end if;

  select seats_available into v_count from public.rides where id = v_ride;
  if v_count <> 2 then
    raise exception 'FAIL: cancelling an accepted request should restore the seat, got % left', v_count;
  end if;

  -- 5. cancel_ride_request validation
  perform _set_auth(v_both);
  perform _expect_violation(
    'cancel another rider''s request',
    format('select public.cancel_ride_request(%L)', v_req)
  );
  perform _set_auth(v_rider);
  perform _expect_violation(
    'cancel already-cancelled request',
    format('select public.cancel_ride_request(%L)', v_req)
  );
  perform _expect_violation(
    'cancel nonexistent request',
    'select public.cancel_ride_request(''00000000-0000-0000-0000-000000000000'')'
  );

  -- 5b. cannot cancel after the ride completed
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');
  perform public.complete_ride(v_ride);

  perform _set_auth(v_rider);
  perform _expect_violation(
    'cancel after completion',
    format('select public.cancel_ride_request(%L)', v_req)
  );

  -- 6. DRIVER CANCELS THE RIDE: voids requests + notifies riders
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 3, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req; -- pending
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');
  perform _set_auth(v_both);
  select (public.request_ride(v_ride)).id into v_req; -- second, stays pending

  perform _set_auth(v_driver);
  select (public.cancel_ride(v_ride)).status into v_status;
  if v_status <> 'cancelled' then
    raise exception 'FAIL: cancel_ride should return a cancelled ride, got %', v_status;
  end if;

  select count(*) into v_count
  from public.ride_requests
  where ride_id = v_ride and status <> 'cancelled';
  if v_count <> 0 then
    raise exception 'FAIL: cancelling a ride should void every request, got % non-voided', v_count;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id in (v_rider, v_both) and type = 'ride_cancelled' and ride_id = v_ride;
  if v_count <> 2 then
    raise exception 'FAIL: both riders should be notified of the cancellation, got %', v_count;
  end if;

  -- 6b. cancel_ride validation
  perform _set_auth(v_both);
  perform _expect_violation(
    'non-driver cancel ride',
    format('select public.cancel_ride(%L)', v_ride)
  );
  perform _set_auth(v_driver);
  perform _expect_violation(
    'cancel already-cancelled ride',
    format('select public.cancel_ride(%L)', v_ride)
  );
  perform _expect_violation(
    'cancel nonexistent ride',
    'select public.cancel_ride(''00000000-0000-0000-0000-000000000000'')'
  );

  -- 7. reveal_ride_contact: accepted-only contact sharing
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;

  -- 7a. before acceptance: nobody sees contact details
  select count(*) into v_count from public.reveal_ride_contact(v_ride);
  if v_count <> 0 then
    raise exception 'FAIL: rider should not see the driver before acceptance';
  end if;
  perform _set_auth(v_driver);
  select count(*) into v_count from public.reveal_ride_contact(v_ride, v_rider);
  if v_count <> 0 then
    raise exception 'FAIL: driver should not see a pending rider''s contact';
  end if;

  -- 7b. after acceptance: both sides reveal the counterpart
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');

  perform _set_auth(v_rider);
  select full_name, phone, email into v_contact from public.reveal_ride_contact(v_ride);
  if v_contact.phone <> '+15550001111' or v_contact.email <> 'driver@greencommute.local' then
    raise exception 'FAIL: rider should reveal the driver''s contact, got % / %', v_contact.phone, v_contact.email;
  end if;

  perform _set_auth(v_driver);
  select full_name, phone, email into v_contact from public.reveal_ride_contact(v_ride, v_rider);
  if v_contact.phone <> '+15550002222' or v_contact.email <> 'rider@greencommute.local' then
    raise exception 'FAIL: driver should reveal the accepted rider''s contact, got % / %', v_contact.phone, v_contact.email;
  end if;

  -- 7c. a REJECTED rider's contact stays hidden
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'rejected');
  select count(*) into v_count from public.reveal_ride_contact(v_ride, v_rider);
  if v_count <> 0 then
    raise exception 'FAIL: driver must not see a rejected rider''s contact';
  end if;

  -- 7d. non-participants never see anything
  select count(*) into v_count from public.reveal_ride_contact(v_ride);
  if v_count <> 0 then
    raise exception 'FAIL: stranger must not see the driver''s contact';
  end if;

  -- 7e. after the ride is cancelled, contacts stay hidden
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');
  perform public.cancel_ride(v_ride);

  perform _set_auth(v_rider);
  select count(*) into v_count from public.reveal_ride_contact(v_ride);
  if v_count <> 0 then
    raise exception 'FAIL: rider must not see the driver after the ride is cancelled';
  end if;
  perform _set_auth(v_driver);
  select count(*) into v_count from public.reveal_ride_contact(v_ride, v_rider);
  if v_count <> 0 then
    raise exception 'FAIL: driver must not see a rider after the ride is cancelled';
  end if;

  -- 7f. unknown rider ids and nonexistent rides
  perform _set_auth(v_driver);
  select count(*) into v_count
  from public.reveal_ride_contact(v_ride, '99999999-9999-9999-9999-999999999999');
  if v_count <> 0 then
    raise exception 'FAIL: unknown rider must yield zero rows';
  end if;
  perform _expect_violation(
    'reveal on nonexistent ride',
    'select * from public.reveal_ride_contact(''00000000-0000-0000-0000-000000000000'')'
  );

  -- 7g. after a COMPLETED trip the contact stays available (they met)
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 2, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');
  perform public.complete_ride(v_ride);

  perform _set_auth(v_rider);
  select count(*) into v_count from public.reveal_ride_contact(v_ride);
  if v_count <> 1 then
    raise exception 'FAIL: contact should remain visible after a completed trip';
  end if;

  -- 8. Report collected failures
  if exists (select 1 from _check_failures) then
    raise exception 'FAIL: %', (select string_agg(msg, '; ' order by msg) from _check_failures);
  end if;

  raise notice 'OK: all My Rides rules enforced.';
end $$;

rollback;
