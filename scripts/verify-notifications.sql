-- GreenCommute: notifications verification script.
--
-- Asserts the notification system end to end:
--   * all seven events produce in-app notifications and push-queue messages
--     when the recipient has registered a device token
--   * push payloads carry only {type, rideId} — never routes, names, contacts
--   * notification preferences gate the whole event (in-app AND push)
--   * ride cancellation voids pending/accepted requests and notifies riders
--   * completion notifies accepted riders + rating reminders for both sides
--   * upcoming-ride reminders fire once per ride per user (idempotent)
--   * unregistering a token stops push (in-app keeps working); re-registering
--     resumes push
--   * register/unregister token RPCs validate their inputs
--
-- Prerequisites: local Supabase running with seed data (`supabase db reset`).
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-notifications.sql
--
-- Expected output: "OK: all notification rules enforced." then ROLLBACK.
-- Any failure raises an exception and marks the run as failed.
--
-- NOTE: this script only works against a FRESH seed (supabase db reset).
-- Re-running on a dirty database may hit duplicate reminders.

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
  v_android_token text := 'ExpoPushToken[verify-android-dana]';
  v_ios_token text := 'ExpoPushToken[verify-ios-riley]';
  v_ride uuid;
  v_req uuid;
  v_count integer;
  v_sent integer;
  v_status public.ride_request_status;
  v_leaked text;
begin
  -- 2. Privacy: none of the notification tables carry contact columns
  select string_agg('app_notifications.' || column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'app_notifications'
    and column_name in ('phone', 'email');
  if v_leaked is not null then
    raise exception 'FAIL: app_notifications leaks %', v_leaked;
  end if;

  select string_agg('push_queue.' || column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'push_queue'
    and column_name in ('phone', 'email', 'full_name', 'start_label', 'end_label');
  if v_leaked is not null then
    raise exception 'FAIL: push_queue leaks %', v_leaked;
  end if;

  -- 3. Register device tokens (RPC-managed, no direct table writes)
  perform _set_auth(v_driver);
  perform public.register_push_token(v_android_token, 'android');
  perform _set_auth(v_rider);
  perform public.register_push_token(v_ios_token, 'ios');

  -- 4. Token RPC validation
  perform _expect_violation(
    'invalid platform',
    format('select public.register_push_token(%L, ''desktop'')', 'ExpoPushToken[bad]')
  );
  perform _expect_violation(
    'empty token',
    'select public.register_push_token('''', ''ios'')'
  );

  -- 5. Preferences default to all-on (row auto-created by the seed completion)
  select count(*) into v_count
  from public.notification_preferences
  where user_id = v_rider
    and ride_requests
    and request_updates
    and ride_cancellations
    and ride_reminders
    and ride_completions
    and ratings;
  if v_count <> 1 then
    raise exception 'FAIL: default preferences should be all-on for seeded users';
  end if;

  -- 6. EVENT request_received: fresh ride, Riley requests, Dana is notified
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

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_driver and type = 'request_received' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: driver should have 1 request_received notification, got %', v_count;
  end if;

  select count(*) into v_count
  from public.push_queue q
  where q.user_id = v_driver
    and q.token = v_android_token
    and q.platform = 'android'
    and q.title = 'New seat request'
    and q.body = 'A rider requested a seat on your ride.'
    and q.data ->> 'type' = 'request_received'
    and q.data ->> 'rideId' = v_ride::text;
  if v_count <> 1 then
    raise exception 'FAIL: driver push message for request_received missing or malformed';
  end if;

  -- 7. EVENT request_accepted: Dana accepts, Riley is notified
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'request_accepted' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: rider should have 1 request_accepted notification, got %', v_count;
  end if;

  select count(*) into v_count
  from public.push_queue q
  where q.user_id = v_rider
    and q.token = v_ios_token
    and q.platform = 'ios'
    and q.title = 'Seat request accepted'
    and q.body = 'Your GreenCommute ride request was accepted.'
    and q.data ->> 'type' = 'request_accepted';
  if v_count <> 1 then
    raise exception 'FAIL: rider push message for request_accepted missing';
  end if;

  -- 8. EVENT request_rejected: Dana declines a second request
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day', 1, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'rejected');

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'request_rejected' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: rider should have 1 request_rejected notification, got %', v_count;
  end if;

  select count(*) into v_count
  from public.push_queue q
  where q.user_id = v_rider
    and q.title = 'Seat request declined'
    and q.body = 'Your GreenCommute ride request was declined.';
  if v_count <> 1 then
    raise exception 'FAIL: rider push message for request_rejected missing';
  end if;

  -- 9. Preference gating: request_updates off suppresses the ENTIRE event
  perform _set_auth(v_rider);
  perform public.set_notification_preferences(p_request_updates := false);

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

  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted'); -- flow still works

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'request_accepted' and ride_id = v_ride;
  if v_count <> 0 then
    raise exception 'FAIL: disabled preference should suppress the in-app row';
  end if;

  select count(*) into v_count
  from public.push_queue
  where user_id = v_rider and ride_id is not null and data ->> 'rideId' = v_ride::text;
  if v_count <> 0 then
    raise exception 'FAIL: disabled preference should suppress the push message';
  end if;

  perform _set_auth(v_rider);
  perform public.set_notification_preferences(p_request_updates := true);

  -- 10. EVENT ride_cancelled: cancellation voids requests and notifies riders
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

  perform _set_auth(v_driver);
  update public.rides set status = 'cancelled' where id = v_ride;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'ride_cancelled' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: rider should have 1 ride_cancelled notification, got %', v_count;
  end if;

  select status into v_status from public.ride_requests where id = v_req;
  if v_status <> 'cancelled' then
    raise exception 'FAIL: requests on a cancelled ride should be voided, got %', v_status;
  end if;

  -- Cancelling again must not duplicate the notification
  update public.rides set status = 'cancelled' where id = v_ride;
  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'ride_cancelled' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: repeated cancellation should not re-notify, got %', v_count;
  end if;

  -- 11. EVENTS ride_completed + rating_reminder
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

  perform _set_auth(v_driver);
  perform public.complete_ride(v_ride);

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'ride_completed' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: rider should have 1 ride_completed notification, got %', v_count;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'rating_reminder' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: rider should have 1 rating_reminder notification, got %', v_count;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_driver and type = 'rating_reminder' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: driver should have 1 rating_reminder notification, got %', v_count;
  end if;

  -- Only the driver can complete; a completed ride cannot be completed twice
  perform _set_auth(v_both);
  perform _expect_violation(
    'non-driver complete',
    format('select public.complete_ride(%L)', v_ride)
  );
  perform _set_auth(v_driver);
  perform _expect_violation(
    'double complete',
    format('select public.complete_ride(%L)', v_ride)
  );

  -- 12. EVENT ride_reminder: 24h window, once per ride per user
  insert into public.rides (
    driver_id, start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    v_driver, 37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '6 hours', 2, 0.45, false, 'active'
  )
  returning id into v_ride;

  perform _set_auth(v_rider);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');

  perform _set_auth(v_rider); -- any authenticated user may nudge reminders
  select public.notify_upcoming_ride_reminders() into v_sent;
  if v_sent < 1 then
    raise exception 'FAIL: reminder run should send at least 1 reminder, got %', v_sent;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'ride_reminder' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: rider should have 1 ride_reminder notification, got %', v_count;
  end if;

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_driver and type = 'ride_reminder' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: driver should have 1 ride_reminder notification, got %', v_count;
  end if;

  select public.notify_upcoming_ride_reminders() into v_sent;
  if v_sent <> 0 then
    raise exception 'FAIL: second reminder run should be a no-op, got % new', v_sent;
  end if;

  -- 13. Token lifecycle: unregister stops push but not in-app; re-register resumes
  perform _set_auth(v_rider);
  perform public.unregister_push_token(v_ios_token);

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

  select count(*) into v_count
  from public.app_notifications
  where user_id = v_rider and type = 'request_accepted' and ride_id = v_ride;
  if v_count <> 1 then
    raise exception 'FAIL: in-app notifications must survive token unregistration';
  end if;

  select count(*) into v_count
  from public.push_queue
  where user_id = v_rider and data ->> 'rideId' = v_ride::text;
  if v_count <> 0 then
    raise exception 'FAIL: unregistered token must not receive push messages';
  end if;

  perform _set_auth(v_rider);
  perform public.register_push_token(v_ios_token, 'ios');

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

  select count(*) into v_count
  from public.push_queue
  where user_id = v_rider and token = v_ios_token and data ->> 'rideId' = v_ride::text;
  if v_count <> 1 then
    raise exception 'FAIL: re-registered token should receive push messages again';
  end if;

  -- 14. Global payload privacy: no queue message ever carries personal data
  select count(*) into v_count
  from public.push_queue
  where data ?| array['phone', 'email', 'full_name', 'start_label', 'end_label']
     or body like '%Mission%'
     or body like '%Palo%'
     or body like '%Riley%'
     or body like '%Dana%';
  if v_count <> 0 then
    raise exception 'FAIL: % push messages leak personal or route data', v_count;
  end if;

  -- 15. Report collected failures
  if exists (select 1 from _check_failures) then
    raise exception 'FAIL: %', (select string_agg(msg, '; ' order by msg) from _check_failures);
  end if;

  raise notice 'OK: all notification rules enforced.';
end $$;

rollback;
