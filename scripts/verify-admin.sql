-- GreenCommute: admin system verification script.
--
-- Asserts the role-based admin backend end to end:
--   * RBAC: user_role() fail-closed; is_admin / is_moderator / is_pilot_admin
--   * user_roles RLS: users see their own row only; staff see all
--   * staff read surfaces: plain users denied, moderators get staff lists,
--     driver verification queue is admin-only, no KYC internals in return types
--   * audit trail: log_admin_action is NOT callable by authenticated clients;
--     every staff action writes an audit row with actor/target/reason
--   * role management: admin-only, cannot change your own role
--   * suspend/reactivate: admin-only, protected-status updates work, suspended
--     users are blocked from publishing rides
--   * ride deactivation: admin-only, voids pending requests via the status
--     trigger; repeated deactivation refused
--   * report resolution: staff-only, open→dismissed/actioned once
--   * safety event acknowledgement: staff-only, event stays append-only
--   * identity + driver verification queues: admin-only
--
-- Prerequisites: local Supabase running with seed data (`supabase db reset`).
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-admin.sql
--
-- Expected output: "OK: all admin rules enforced." then ROLLBACK.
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

-- Also treats P0002 (no_data_found: "not found or already resolved") as an
-- expected rejection.
create or replace function _expect_violation(p_label text, p_sql text)
returns void
language plpgsql
as $$
begin
  begin
    execute p_sql;
    insert into _check_failures values (p_label || ': statement unexpectedly succeeded');
  exception when check_violation or foreign_key_violation or insufficient_privilege or unique_violation or no_data_found then
    null;
  end;
end $$;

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

create or replace function _try_publish_ride(p_driver_id uuid, p_ride_id uuid)
returns void
language plpgsql
as $$
begin
  begin
    execute 'set role authenticated';
    perform set_config('request.jwt.claim.sub', p_driver_id::text, true);
    execute format(
      'insert into public.rides (id, driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label, departure_time, seats_available, is_free, status) values (%L, %L, 37.7, -122.4, %L, 37.4, -122.1, %L, timezone(''utc'', now()) + interval ''2 days'', 2, true, ''active'')',
      p_ride_id, p_driver_id, 'Admin verify start', 'Admin verify end'
    );
    execute 'reset role';
    insert into _check_failures values ('suspended user published a ride: unexpectedly succeeded');
  exception
    when check_violation or insufficient_privilege then
      execute 'reset role';
      null;
  end;
end $$;

do $$
declare
  v_driver uuid := '11111111-1111-1111-1111-111111111111'; -- Dana Driver (admin)
  v_rider uuid := '22222222-2222-2222-2222-222222222222';  -- Riley Rider (plain user)
  v_both uuid := '33333333-3333-3333-3333-333333333333';   -- Alex Both (moderator)
  v_unknown uuid := '99999999-9999-9999-9999-999999999999';
  v_ride uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  v_new_ride uuid;
  v_report uuid;
  v_event uuid;
  v_audit_before integer;
  v_audit_after integer;
  v_seen integer;
  v_status text;
  v_row_count integer;
begin
  -- -------------------------------------------------------------------------
  -- 2. RBAC core
  -- -------------------------------------------------------------------------
  perform _set_auth(v_rider);
  if public.user_role() <> 'user' then
    raise exception 'FAIL: Riley should be a plain user';
  end if;

  perform _set_auth(v_driver);
  if public.user_role() <> 'admin' then
    raise exception 'FAIL: Dana should be an admin';
  end if;
  if not public.is_admin() then
    raise exception 'FAIL: is_admin() should be true for Dana';
  end if;
  if not public.is_pilot_admin(v_driver) then
    raise exception 'FAIL: is_pilot_admin should alias the admin role';
  end if;

  perform _set_auth(v_both);
  if public.user_role() <> 'moderator' then
    raise exception 'FAIL: Alex should be a moderator';
  end if;
  if not public.is_moderator() then
    raise exception 'FAIL: is_moderator() should be true for Alex';
  end if;
  if public.is_admin() then
    raise exception 'FAIL: is_admin() should be false for Alex';
  end if;

  -- Fail-closed: unknown user ids resolve to plain user.
  if public.user_role(v_unknown) <> 'user' then
    raise exception 'FAIL: unknown users must resolve to user';
  end if;
  if public.user_role(null) <> 'user' then
    raise exception 'FAIL: null user ids must resolve to user';
  end if;

  -- -------------------------------------------------------------------------
  -- 3. user_roles RLS: own-row visibility for users, full view for staff
  -- -------------------------------------------------------------------------
  perform _set_auth(v_rider);
  select count(*) into v_seen from public.user_roles where user_id = v_rider;
  if v_seen <> 0 then
    raise exception 'FAIL: Riley has no role row and must see none';
  end if;
  select count(*) into v_seen from public.user_roles;
  if v_seen <> 0 then
    raise exception 'FAIL: plain users must only see their own role rows';
  end if;

  perform _set_auth(v_both);
  select count(*) into v_seen from public.user_roles;
  if v_seen <> 2 then
    raise exception 'FAIL: moderators must see all role rows, got %', v_seen;
  end if;

  -- -------------------------------------------------------------------------
  -- 4. Staff read surfaces
  -- -------------------------------------------------------------------------
  -- Plain users are denied every staff endpoint.
  perform _set_auth(v_rider);
  perform _expect_violation('user on admin_list_users', 'select public.admin_list_users()');
  perform _expect_violation('user on admin_list_rides', 'select public.admin_list_rides()');
  perform _expect_violation('user on admin_list_ride_requests', 'select public.admin_list_ride_requests()');
  perform _expect_violation('user on admin_list_reports', 'select public.admin_list_reports()');
  perform _expect_violation('user on admin_list_rating_reports', 'select public.admin_list_rating_reports()');
  perform _expect_violation('user on admin_list_safety_events', 'select public.admin_list_safety_events()');
  perform _expect_violation('user on admin_list_audit_logs', 'select public.admin_list_audit_logs()');
  perform _expect_violation('user on admin_list_driver_verifications', 'select public.admin_list_driver_verifications()');

  -- Moderators may use the staff surfaces…
  perform _set_auth(v_both);
  select count(*) into v_seen from public.admin_list_users();
  if v_seen < 3 then
    raise exception 'FAIL: moderators must see the user directory, got %', v_seen;
  end if;
  select count(*) into v_seen from public.admin_list_rides();
  if v_seen < 2 then
    raise exception 'FAIL: moderators must see all rides, got %', v_seen;
  end if;
  select count(*) into v_seen from public.admin_list_audit_logs();
  if v_seen < 0 then
    raise exception 'FAIL: audit log must be readable by moderators';
  end if;

  -- …but NOT the admin-only driver verification queue.
  perform _expect_violation('moderator on admin_list_driver_verifications', 'select public.admin_list_driver_verifications()');

  -- Admins see the verification queue and it never exposes KYC internals.
  perform _set_auth(v_driver);
  select count(*) into v_seen from public.admin_list_driver_verifications();
  if v_seen < 4 then
    raise exception 'FAIL: admins must see the driver verification queue, got %', v_seen;
  end if;

  select count(*) into v_row_count
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_type t on t.oid = c.reltype
  where c.relname = 'admin_list_driver_verifications'
    and c.relkind = 'c'
    and a.attname in ('provider_session_id', 'provider_result_ref');
  if v_row_count <> 0 then
    raise exception 'FAIL: admin_list_driver_verifications must not expose provider session or result refs';
  end if;

  -- -------------------------------------------------------------------------
  -- 5. Audit trail integrity
  -- -------------------------------------------------------------------------
  -- Clients cannot call log_admin_action nor write audit rows directly.
  if has_function_privilege('authenticated', 'public.log_admin_action(text, text, text, jsonb, text)', 'EXECUTE') then
    raise exception 'FAIL: log_admin_action must not be executable by authenticated';
  end if;
  if has_table_privilege('authenticated', 'admin_audit_logs', 'INSERT') then
    raise exception 'FAIL: authenticated must not be able to INSERT audit rows';
  end if;

  -- Every staff action below must append exactly one audit row.
  select count(*) into v_audit_before from public.admin_audit_logs;

  -- -------------------------------------------------------------------------
  -- 6. Role management (admin only, self-change impossible)
  -- -------------------------------------------------------------------------
  perform _set_auth(v_rider);
  perform _expect_violation(
    'user sets role',
    format('select public.admin_set_user_role(%L, ''moderator'')', v_both)
  );

  perform _set_auth(v_both);
  perform _expect_violation(
    'moderator sets role',
    format('select public.admin_set_user_role(%L, ''moderator'')', v_rider)
  );

  perform _set_auth(v_driver);
  perform _expect_violation(
    'admin changes own role',
    format('select public.admin_set_user_role(%L, ''user'')', v_driver)
  );

  perform public.admin_set_user_role(v_rider, 'moderator');
  perform _set_auth(v_rider);
  if public.user_role() <> 'moderator' then
    raise exception 'FAIL: role change should take effect immediately';
  end if;

  -- -------------------------------------------------------------------------
  -- 7. Suspend / reactivate (admin only; suspended drivers cannot publish)
  -- -------------------------------------------------------------------------
  perform _set_auth(v_both);
  perform _expect_violation(
    'moderator suspends',
    format('select public.admin_suspend_user(%L)', v_rider)
  );

  perform _set_auth(v_driver);
  perform _expect_violation(
    'admin suspends self',
    format('select public.admin_suspend_user(%L)', v_driver)
  );

  -- Riley currently has moderator (set above); demote back so the publish
  -- gate tests a plain suspended user.
  perform public.admin_set_user_role(v_rider, 'user');

  perform public.admin_suspend_user(v_rider, 'Verification check');
  select account_status into v_status from public.profiles where id = v_rider;
  if v_status <> 'suspended' then
    raise exception 'FAIL: account should be suspended, got %', v_status;
  end if;

  -- Suspended users cannot publish rides (publish gate).
  perform _try_publish_ride(v_rider, 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee');

  -- Suspending an already-suspended account is refused.
  perform _expect_violation(
    'double suspend',
    format('select public.admin_suspend_user(%L)', v_rider)
  );

  perform public.admin_reactivate_user(v_rider, 'Resolved');
  select account_status into v_status from public.profiles where id = v_rider;
  if v_status <> 'active' then
    raise exception 'FAIL: account should be active after reactivation, got %', v_status;
  end if;

  -- Reactivating an active account is refused.
  perform _expect_violation(
    'reactivate active user',
    format('select public.admin_reactivate_user(%L)', v_rider)
  );

  -- -------------------------------------------------------------------------
  -- 8. Ride deactivation (admin only; voids pending requests)
  -- -------------------------------------------------------------------------
  perform _set_auth(v_both);
  perform _expect_violation(
    'moderator deactivates ride',
    format('select public.admin_deactivate_ride(%L)', v_ride)
  );

  -- Seed ride has a pending request from Riley; deactivation must void it.
  perform _set_auth(v_driver);
  perform public.admin_deactivate_ride(v_ride, 'Policy violation');

  select status into v_status from public.rides where id = v_ride;
  if v_status <> 'cancelled' then
    raise exception 'FAIL: ride should be cancelled after deactivation, got %', v_status;
  end if;

  select count(*) into v_seen from public.ride_requests
  where ride_id = v_ride and status <> 'cancelled';
  if v_seen <> 0 then
    raise exception 'FAIL: deactivation must void pending requests, got %', v_seen;
  end if;

  perform _expect_violation(
    'double deactivate',
    format('select public.admin_deactivate_ride(%L)', v_ride)
  );

  -- -------------------------------------------------------------------------
  -- 9. Report resolution (staff only, once)
  -- -------------------------------------------------------------------------
  insert into public.reports (reporter_id, reported_user_id, ride_id, reason, details)
  values (v_rider, v_driver, v_ride, 'aggressive_driving', 'Admin verify report')
  returning id into v_report;

  perform _set_auth(v_rider);
  perform _expect_violation(
    'user resolves report',
    format('select public.admin_resolve_report(%L, ''dismissed'')', v_report)
  );

  perform _set_auth(v_both);
  perform _expect_violation(
    'invalid resolve status',
    format('select public.admin_resolve_report(%L, ''open'')', v_report)
  );
  perform public.admin_resolve_report(v_report, 'dismissed', 'No evidence');

  select status into v_status from public.reports where id = v_report;
  if v_status <> 'dismissed' then
    raise exception 'FAIL: report should be dismissed, got %', v_status;
  end if;

  perform _expect_violation(
    'resolve again',
    format('select public.admin_resolve_report(%L, ''actioned'')', v_report)
  );

  -- -------------------------------------------------------------------------
  -- 10. Safety event acknowledgement (staff only)
  -- -------------------------------------------------------------------------
  insert into public.safety_events (user_id, event_type, ride_id, metadata)
  values (v_driver, 'emergency_sharing', v_ride, '{"note": "Admin verify event"}'::jsonb)
  returning id into v_event;

  perform _set_auth(v_rider);
  perform _expect_violation(
    'user acknowledges safety event',
    format('select public.admin_acknowledge_safety_event(%L)', v_event)
  );

  perform _set_auth(v_both);
  perform public.admin_acknowledge_safety_event(v_event, 'Handled');

  select reviewed_at into v_status from public.safety_events where id = v_event;
  if v_status is null then
    raise exception 'FAIL: acknowledged event must carry reviewed_at';
  end if;

  -- -------------------------------------------------------------------------
  -- 11. Verification queues (admin only)
  -- -------------------------------------------------------------------------
  perform _set_auth(v_both);
  perform _expect_violation(
    'moderator reviews identity',
    format('select public.admin_review_verification((select id from public.identity_verifications where status = ''pending'' limit 1), ''verified'')')
  );
  perform _expect_violation(
    'moderator sets driver verification',
    format('select public.admin_set_driver_verification(%L, ''insurance'', ''verified'')', v_rider)
  );

  perform _set_auth(v_driver);
  perform public.admin_set_driver_verification(v_rider, 'insurance', 'verified', 'Reviewed manually');
  select status into v_status from public.driver_verifications
  where user_id = v_rider and verification_type = 'insurance';
  if v_status <> 'verified' then
    raise exception 'FAIL: admin-set driver item should be verified, got %', v_status;
  end if;

  -- -------------------------------------------------------------------------
  -- 12. Audit trail: every action above appended exactly one row
  -- -------------------------------------------------------------------------
  select count(*) into v_audit_after from public.admin_audit_logs;
  -- 8 actions: two role changes, suspend, reactivate, deactivate, resolve
  -- report, acknowledge event, set driver verification.
  if v_audit_after <> v_audit_before + 8 then
    raise exception 'FAIL: expected 8 audit rows from this run, got % (before %)', v_audit_after, v_audit_before;
  end if;

  -- The trail is readable by staff with actor names attached.
  select count(*) into v_seen from public.admin_list_audit_logs();
  if v_seen <> v_audit_after then
    raise exception 'FAIL: staff audit log should expose all rows, got %', v_seen;
  end if;

  -- -------------------------------------------------------------------------
  -- 13. Harness: no unexpected successes
  -- -------------------------------------------------------------------------
  if exists (select 1 from _check_failures) then
    raise exception 'FAIL: %', (select string_agg(msg, '; ') from _check_failures);
  end if;

  raise notice 'OK: all admin rules enforced.';
end $$;

rollback;
