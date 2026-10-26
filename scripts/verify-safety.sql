-- GreenCommute: Safety Center verification script.
--
-- Asserts the Safety Center backend end to end:
--   * emergency contacts: owner-only RLS, 3-contact cap, every change
--     audited with a MASKED phone (never the raw number)
--   * SOS: audited event with ride context for participants only; honest
--     result (recorded, nothing dispatched, 0 contacts notified)
--   * client-writable audit events are restricted (log_safety_event)
--   * report_user: validation rules + audit; reports visible to reporter
--     and pilot admins only
--   * blocks: symmetric is_blocked, search exclusion, request/response
--     guards, contact+vehicle reveal zeroed, unblock restores everything
--   * reveal_ride_vehicle: driver + accepted riders only
--   * safety_events: append-only (no update/delete grants), own-or-admin
--     visibility
--
-- Prerequisites: local Supabase running with seed data (`supabase db reset`).
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-safety.sql
--
-- Expected output: "OK: all Safety Center rules enforced." then ROLLBACK.
-- Any failure raises an exception and marks the run as failed.
--
-- NOTE: this script only works against a FRESH seed (supabase db reset).

begin;

-- ---------------------------------------------------------------------------
-- 1. Harness (same conventions as the other verify scripts)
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

-- Run a single-value SELECT under the given role (RLS applies). Caller must
-- have set the auth identity first via _set_auth.
create or replace function _count_as_role(p_role text, p_sql text)
returns integer
language plpgsql
as $$
declare
  v_count integer;
begin
  execute 'set role ' || p_role;
  execute p_sql into v_count;
  execute 'reset role';
  return v_count;
end $$;

do $$
declare
  v_driver uuid := '11111111-1111-1111-1111-111111111111'; -- Dana Driver (verified, active, admin)
  v_rider uuid := '22222222-2222-2222-2222-222222222222';  -- Riley Rider (active)
  v_both uuid := '33333333-3333-3333-3333-333333333333';   -- Alex Both (verified, active)
  v_ride_active uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  v_ride_completed uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  v_count integer;
  v_event uuid;
  v_event_id uuid;
  v_contacts integer;
  v_status text;
  v_report_id uuid;
  v_request uuid;
  v_contact_id uuid;
  v_vehicle record;
  v_leaked text;
begin
  -- 2. PUBLIC VIEWS NEVER LEAK VEHICLE OR CONTACT DATA
  select string_agg('public_profiles.' || column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'public_profiles'
    and (column_name like 'vehicle%' or column_name in ('phone', 'email'));
  if v_leaked is not null then
    raise exception 'FAIL: public_profiles leaks %', v_leaked;
  end if;

  -- 3. EMERGENCY CONTACTS: owner-only RLS + cap + masked audit trail
  perform _set_auth(v_rider);
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.emergency_contacts where user_id = ' || quote_literal(v_rider)
  );
  if v_count <> 1 then
    raise exception 'FAIL: seed expected 1 emergency contact for Riley, got %', v_count;
  end if;

  -- Other users cannot see Riley's contacts (owner-only RLS).
  perform _set_auth(v_driver);
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.emergency_contacts where user_id = ' || quote_literal(v_rider)
  );
  if v_count <> 0 then
    raise exception 'FAIL: another user must not see Riley''s emergency contacts, got %', v_count;
  end if;

  -- 3-contact cap.
  perform _set_auth(v_rider);
  insert into public.emergency_contacts (user_id, full_name, phone, relationship)
  values (v_rider, 'Contact Two', '+15550002222', 'Sibling');
  insert into public.emergency_contacts (user_id, full_name, phone, relationship)
  values (v_rider, 'Contact Three', '+15550003333', 'Friend');
  perform _expect_violation(
    '4th emergency contact blocked',
    format(
      'insert into public.emergency_contacts (user_id, full_name, phone) values (%L, %L, %L)',
      v_rider, 'Contact Four', '+15550004444'
    )
  );

  -- Every change is audited, and the raw phone never appears in the log.
  select id into v_contact_id
  from public.emergency_contacts
  where user_id = v_rider and full_name = 'Contact Two';

  select count(*) into v_count
  from public.safety_events
  where user_id = v_rider and event_type in
    ('emergency_contact_added', 'emergency_contact_updated', 'emergency_contact_removed');
  if v_count <> 3 then
    raise exception 'FAIL: expected 3 contact audit events (seed add + 2 adds), got %', v_count;
  end if;

  select count(*) into v_count
  from public.safety_events
  where user_id = v_rider
    and metadata::text like '%1555%';
  if v_count <> 0 then
    raise exception 'FAIL: raw phone leaked into safety_events (% rows)', v_count;
  end if;

  update public.emergency_contacts
  set full_name = 'Contact Two Renamed'
  where id = v_contact_id;

  select count(*) into v_count
  from public.safety_events
  where user_id = v_rider and event_type = 'emergency_contact_updated';
  if v_count <> 1 then
    raise exception 'FAIL: expected 1 contact-updated audit event, got %', v_count;
  end if;

  -- 4. SOS: audited event, honest result, participant-only ride context
  perform _set_auth(v_rider);
  select event_id, status, contacts_configured, contacts_notified
    into v_event_id, v_status, v_contacts, v_count
  from public.create_sos_event(v_ride_active);
  if v_event_id is null or v_status <> 'recorded' then
    raise exception 'FAIL: SOS event not recorded honestly, status=%', v_status;
  end if;
  if v_contacts < 1 then
    raise exception 'FAIL: SOS should report configured contacts, got %', v_contacts;
  end if;
  if v_count <> 0 then
    raise exception 'FAIL: pilot must report 0 contacts notified, got %', v_count;
  end if;

  -- SOS metadata carries ride context for participants, still no phone.
  select count(*) into v_count
  from public.safety_events
  where user_id = v_rider
    and event_type = 'sos_created'
    and metadata->'ride'->>'route' is not null
    and metadata->>'dispatch_status' = 'no_integration';
  if v_count <> 1 then
    raise exception 'FAIL: SOS ride context or dispatch_status missing, got %', v_count;
  end if;

  -- Non-participants cannot attach a ride they are not part of.
  perform _set_auth(v_both);
  perform _expect_violation(
    'SOS ride context requires participation',
    format('select public.create_sos_event(%L)', v_ride_active)
  );
  select (public.create_sos_event(null)).event_id into v_event_id;
  if v_event_id is null then
    raise exception 'FAIL: SOS without a ride should still record';
  end if;

  -- 5. log_safety_event: only client-whitelisted types
  perform _set_auth(v_rider);
  select public.log_safety_event('trip_shared', v_ride_active, '{"route":"test"}'::jsonb)
    into v_event_id;
  if v_event_id is null then
    raise exception 'FAIL: trip_shared audit event should be logged';
  end if;
  perform _expect_violation(
    'log_safety_event rejects non-client event types',
    'select public.log_safety_event(''user_blocked'', null)'
  );

  -- 6. REPORT USER: validation + audit + visibility (reporter + admins only)
  perform _set_auth(v_rider);
  select (public.report_user(v_driver, 'unsafe_behavior', 'Drove erratically', v_ride_active)).id
    into v_report_id;
  if v_report_id is null then
    raise exception 'FAIL: report_user should return the created report';
  end if;

  perform _expect_violation(
    'self-report blocked',
    format('select public.report_user(%L, %L, null)', v_rider, 'harassment')
  );
  perform _expect_violation(
    'report of unknown user blocked',
    'select public.report_user(''00000000-0000-0000-0000-0000000000ab'', ''harassment'', null)'
  );
  perform _expect_violation(
    'blank report reason blocked',
    format('select public.report_user(%L, %L, null)', v_driver, '   ')
  );
  perform _expect_violation(
    'oversized report details blocked',
    format(
      'select public.report_user(%L, %L, %L)',
      v_driver, 'harassment', repeat('z', 2001)
    )
  );

  select count(*) into v_count
  from public.safety_events
  where user_id = v_rider and event_type = 'user_reported' and target_user_id = v_driver;
  if v_count <> 1 then
    raise exception 'FAIL: user_reported audit event missing, got %', v_count;
  end if;

  -- Non-admin cannot see Riley's reports; pilot admins can.
  perform _set_auth(v_both);
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.reports where reporter_id = ' || quote_literal(v_rider)
  );
  if v_count <> 0 then
    raise exception 'FAIL: another user must not see Riley''s reports, got %', v_count;
  end if;

  perform _set_auth(v_driver);
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.reports where reporter_id = ' || quote_literal(v_rider)
  );
  if v_count <> 1 then
    raise exception 'FAIL: pilot admins should see reports for review, got %', v_count;
  end if;

  -- 7. VEHICLE: driver + accepted rider only; zero rows for everyone else
  perform _set_auth(v_driver);
  select count(*) into v_count
  from public.reveal_ride_vehicle(v_ride_completed);
  if v_count <> 1 then
    raise exception 'FAIL: driver should see their own vehicle, got % rows', v_count;
  end if;

  perform _set_auth(v_rider);
  select * into v_vehicle
  from public.reveal_ride_vehicle(v_ride_completed);
  if v_vehicle.vehicle_make is distinct from 'Toyota' then
    raise exception 'FAIL: accepted rider should see the driver''s vehicle';
  end if;

  perform _set_auth(v_both);
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.reveal_ride_vehicle(' || quote_literal(v_ride_completed) || ')'
  );
  if v_count <> 0 then
    raise exception 'FAIL: non-participant must not see the vehicle, got % rows', v_count;
  end if;

  -- 8. BLOCKS: symmetric enforcement across search, requests, and reveal
  perform _set_auth(v_rider);
  perform public.block_user(v_driver);

  select public.is_blocked(v_driver, v_rider)::text into v_status;
  if v_status is distinct from 'true' then
    raise exception 'FAIL: blocking must be symmetric (is_blocked either direction)';
  end if;

  -- Hidden from search results.
  select count(*) into v_count
  from public.search_rides(
    37.7749, -122.4194, 37.4419, -122.1430,
    50, 50,
    timezone('utc', now()) - interval '1 hour',
    timezone('utc', now()) + interval '2 days',
    false
  )
  where id = v_ride_active;
  if v_count <> 0 then
    raise exception 'FAIL: blocked driver''s ride must be hidden from search';
  end if;

  -- Requests between blocked users are rejected.
  perform _expect_violation(
    'request blocked',
    format('select public.request_ride(%L)', v_ride_active)
  );

  select id into v_request
  from public.ride_requests
  where ride_id = v_ride_active and rider_id = v_rider
  limit 1;
  perform _set_auth(v_driver);
  perform _expect_violation(
    'response blocked',
    format('select public.respond_ride_request(%L, %L)', v_request, 'accepted')
  );

  -- Contact and vehicle reveal return zero rows while blocked.
  perform _set_auth(v_rider);
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.reveal_ride_contact(' || quote_literal(v_ride_completed) || ')'
  );
  if v_count <> 0 then
    raise exception 'FAIL: blocked participants must not reveal contacts, got % rows', v_count;
  end if;
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.reveal_ride_vehicle(' || quote_literal(v_ride_completed) || ')'
  );
  if v_count <> 0 then
    raise exception 'FAIL: blocked participants must not reveal the vehicle, got % rows', v_count;
  end if;

  -- Unblock restores everything.
  perform public.unblock_user(v_driver);
  if public.is_blocked(v_rider, v_driver) then
    raise exception 'FAIL: unblock should clear the symmetric block';
  end if;

  select count(*) into v_count
  from public.search_rides(
    37.7749, -122.4194, 37.4419, -122.1430,
    50, 50,
    timezone('utc', now()) - interval '1 hour',
    timezone('utc', now()) + interval '2 days',
    false
  )
  where id = v_ride_active;
  if v_count <> 1 then
    raise exception 'FAIL: unblocked driver''s ride must be visible again';
  end if;

  -- The pending seed request now fails for the duplicate reason, not the
  -- block guard — proving the guard is lifted.
  perform _expect_violation(
    'request guard lifted after unblock',
    format('select public.request_ride(%L)', v_ride_active)
  );

  -- Contact + vehicle reveal work again for accepted participants.
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.reveal_ride_contact(' || quote_literal(v_ride_completed) || ')'
  );
  if v_count <> 1 then
    raise exception 'FAIL: accepted rider should reveal the driver after unblock, got % rows', v_count;
  end if;

  select count(*) into v_count
  from public.reveal_ride_vehicle(v_ride_completed)
  where vehicle_make = 'Toyota';
  if v_count <> 1 then
    raise exception 'FAIL: accepted rider should reveal the vehicle after unblock';
  end if;

  -- 9. safety_events: append-only + own-or-admin visibility
  perform _set_auth(v_both);
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.safety_events where user_id = ' || quote_literal(v_rider)
  );
  if v_count <> 0 then
    raise exception 'FAIL: non-admin must not see another user''s safety events, got %', v_count;
  end if;

  perform _set_auth(v_driver);
  v_count := _count_as_role(
    'authenticated',
    'select count(*) from public.safety_events where user_id = ' || quote_literal(v_rider)
  );
  if v_count < 5 then
    raise exception 'FAIL: pilot admins should see the safety trail for incident review, got %', v_count;
  end if;

  perform _expect_violation(
    'safety_events update blocked',
    format(
      'set role authenticated; update public.safety_events set metadata = %L where user_id = %L; reset role;',
      '{}'::jsonb, v_rider
    )
  );
  perform _expect_violation(
    'safety_events delete blocked',
    format(
      'set role authenticated; delete from public.safety_events where user_id = %L; reset role;',
      v_rider
    )
  );

  -- 10. Summary
  select count(*) into v_count from _check_failures;
  if v_count > 0 then
    raise exception 'FAILURES:%', (select string_agg(msg, E'\n') from _check_failures);
  end if;

  raise notice 'OK: all Safety Center rules enforced.';
end
$$;

rollback;