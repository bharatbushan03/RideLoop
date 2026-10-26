-- GreenCommute: Driver verification verification script.
--
-- Asserts the driver verification backend end to end:
--   * pilot_config: seed rows, pilot_config_bool defaults (fail-closed), admin toggle
--   * driver_verifications: own-or-admin RLS, no client writes (RPC-only)
--   * driver_verification_complete: identity verified AND all four items verified/not expired
--   * ride publishing gate: INSERT gated when REQUIRE_DRIVER_VERIFICATION is on,
--     UPDATEs never blocked mid-pilot, gate toggles with config (no code change)
--   * dev_mark_driver_verification: DEVELOPMENT ONLY records, refuses when the
--     DEV_MOCK_VERIFICATION_ENABLED config is off
--   * admin_set_driver_verification: pilot-admin only, manual (non-mock) records
--   * privacy: no driver verification internals in public_profiles; item summaries
--     never expose other users' records
--
-- Prerequisites: local Supabase running with seed data (`supabase db reset`).
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-driver-verification.sql
--
-- Expected output: "OK: all driver verification rules enforced." then ROLLBACK.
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

-- Run a ride INSERT under the authenticated role and record whether it was
-- rejected with the publish-gate check violation.
create or replace function _try_publish_ride(p_label text, p_driver_id uuid, p_ride_id uuid)
returns void
language plpgsql
as $$
begin
  begin
    execute 'set role authenticated';
    perform set_config('request.jwt.claim.sub', p_driver_id::text, true);
    execute format(
      'insert into public.rides (id, driver_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label, departure_time, seats_available, is_free, status) values (%L, %L, 37.7, -122.4, %L, 37.4, -122.1, %L, timezone(''utc'', now()) + interval ''2 days'', 2, true, ''active'')',
      p_ride_id, p_driver_id, 'Verify start', 'Verify end'
    );
    insert into _check_failures values (p_label || ': ride insert unexpectedly succeeded');
  exception when check_violation then
    null;
  end;
  execute 'reset role';
end $$;

do $$
declare
  v_driver uuid := '11111111-1111-1111-1111-111111111111'; -- Dana Driver (verified, active, admin)
  v_rider uuid := '22222222-2222-2222-2222-222222222222';  -- Riley Rider (active)
  v_both uuid := '33333333-3333-3333-3333-333333333333';   -- Alex Both (verified, active)
  v_ride_active uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  v_count integer;
  v_required boolean;
  v_complete boolean;
  v_row record;
  v_item record;
  v_leaked text;
  v_enum_count integer;
begin
  -- 2. SEED SANITY
  v_count := _count_as_role('anon', 'select count(*) from public.pilot_config');
  if v_count <> 2 then
    raise exception 'FAIL: expected 2 pilot_config rows (REQUIRE_DRIVER_VERIFICATION, DEV_MOCK_VERIFICATION_ENABLED), got %', v_count;
  end if;

  v_count := _count_as_role('anon', 'select count(*) from public.driver_verifications where user_id = ' || quote_literal(v_driver));
  if v_count <> 4 then
    raise exception 'FAIL: seed expected 4 driver items for Dana, got %', v_count;
  end if;

  -- 3. CONFIG: fail-closed default + explicit values
  perform set_config('request.jwt.claim.sub', v_driver::text, true);
  select public.pilot_config_bool('REQUIRE_DRIVER_VERIFICATION') into v_required;
  if v_required is distinct from true then
    raise exception 'FAIL: REQUIRE_DRIVER_VERIFICATION must read true from seed, got %', v_required;
  end if;

  select public.driver_verification_required() into v_required;
  if v_required is distinct from true then
    raise exception 'FAIL: driver_verification_required() must be true, got %', v_required;
  end if;

  -- Missing key falls back to the caller-supplied default (fail-open when asked).
  select public.pilot_config_bool('MISSING_CONFIG_KEY', false) into v_required;
  if v_required is distinct from false then
    raise exception 'FAIL: missing config key must fall back to default false, got %', v_required;
  end if;

  -- 4. COMPLETENESS: identity verified AND all four items verified/not expired
  select public.driver_verification_complete(v_driver) into v_complete;
  if v_complete is distinct from true then
    raise exception 'FAIL: Dana is fully verified — complete() must be true, got %', v_complete;
  end if;

  select public.driver_verification_complete(v_rider) into v_complete;
  if v_complete is distinct from false then
    raise exception 'FAIL: Riley (identity pending, partial items) must NOT be complete';
  end if;

  select public.driver_verification_complete(v_both) into v_complete;
  if v_complete is distinct from false then
    raise exception 'FAIL: Alex (identity verified but no driver items) must NOT be complete';
  end if;

  -- Expiry counts as incomplete: expire Dana's insurance and complete() must flip false.
  perform _set_auth(v_driver);
  select * into v_row from public.admin_set_driver_verification(
    v_driver, 'insurance', 'verified', 'Expiry test', timezone('utc', now()) - interval '1 day'
  );
  select public.driver_verification_complete(v_driver) into v_complete;
  if v_complete is distinct from false then
    raise exception 'FAIL: expired insurance must make complete() false';
  end if;
  select * into v_row from public.admin_set_driver_verification(v_driver, 'insurance', 'verified', 'Restored after expiry test');
  select public.driver_verification_complete(v_driver) into v_complete;
  if v_complete is distinct from true then
    raise exception 'FAIL: renewing insurance must restore complete() to true';
  end if;

  -- 5. PRIVACY: items RPC returns OWN rows only
  perform _set_auth(v_both);
  v_count := _count_as_role('authenticated', 'select count(*) from public.get_driver_verification_items()');
  if v_count <> 0 then
    raise exception 'FAIL: Alex must see 0 driver items (none of his own), got %', v_count;
  end if;

  perform _set_auth(v_driver);
  v_count := _count_as_role('authenticated', 'select count(*) from public.get_driver_verification_items()');
  if v_count <> 4 then
    raise exception 'FAIL: Dana must see exactly 4 driver items, got %', v_count;
  end if;

  -- Every seeded item is clearly a DEVELOPMENT ONLY mock.
  for v_item in
    select is_dev_mock, notes from public.get_driver_verification_items()
  loop
    if v_item.is_dev_mock is distinct from true then
      raise exception 'FAIL: all seeded items must be is_dev_mock = true';
    end if;
    if v_item.notes not like 'DEVELOPMENT ONLY%' then
      raise exception 'FAIL: dev-mock notes must begin with DEVELOPMENT ONLY, got %', v_item.notes;
    end if;
  end loop;

  -- RLS: subject + admins only. Dana (admin) may read Riley's rows; Alex may not.
  perform _set_auth(v_driver);
  v_count := _count_as_role('authenticated', 'select count(*) from public.driver_verifications where user_id = ' || quote_literal(v_rider));
  if v_count <> 1 then
    raise exception 'FAIL: pilot admin must see Riley''s 1 driver item, got %', v_count;
  end if;

  perform _set_auth(v_both);
  v_count := _count_as_role('authenticated', 'select count(*) from public.driver_verifications where user_id = ' || quote_literal(v_rider));
  if v_count <> 0 then
    raise exception 'FAIL: non-admin must not see Riley''s driver items, got %', v_count;
  end if;

  -- 6. NO CLIENT WRITES: RPC-only
  perform _set_auth(v_rider);
  perform _expect_violation(
    'direct driver_verifications update',
    'update public.driver_verifications set status = ''verified'' where user_id = ' || quote_literal(v_rider)
  );
  perform _expect_violation(
    'direct driver_verifications insert',
    format(
      'insert into public.driver_verifications (user_id, verification_type, status) values (%L, ''vehicle'', ''verified'')',
      v_rider
    )
  );

  -- 7. PUBLISH GATE: new rides blocked for incomplete drivers
  -- Riley: identity pending. Alex: identity verified but zero items. Both blocked.
  perform _try_publish_ride('publish gate Riley (identity pending)', v_rider, 'cccccccc-cccc-cccc-cccc-cccccccccccc');
  perform _try_publish_ride('publish gate Alex (identity verified, no items)', v_both, 'dddddddd-dddd-dddd-dddd-dddddddddddd');
  v_count := (select count(*) from _check_failures);
  if v_count <> 0 then
    raise exception 'FAIL: publish gate did not reject unverified drivers: %', (select string_agg(msg, '; ') from _check_failures);
  end if;

  -- Dana (complete) publishes fine.
  perform _try_publish_ride('publish gate Dana (complete)', v_driver, 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee');
  v_count := (select count(*) from _check_failures);
  if v_count <> 0 then
    raise exception 'FAIL: Dana should be able to publish: %', (select string_agg(msg, '; ') from _check_failures);
  end if;
  delete from public.rides where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

  -- 8. GATE IS CONFIG-DRIVEN: flipping the config flips the gate (no code change)
  perform _set_auth(v_driver);
  select * into v_row from public.admin_set_pilot_config('REQUIRE_DRIVER_VERIFICATION', 'false'::jsonb);
  perform _try_publish_ride('publish gate Riley with config off', v_rider, 'cccccccc-cccc-cccc-cccc-cccccccccccc');
  v_count := (select count(*) from _check_failures);
  if v_count <> 0 then
    raise exception 'FAIL: disabling the requirement must open publishing: %', (select string_agg(msg, '; ') from _check_failures);
  end if;
  v_count := _count_as_role('anon', 'select count(*) from public.rides where driver_id = ' || quote_literal(v_rider));
  if v_count <> 1 then
    raise exception 'FAIL: Riley''s ride must exist once the requirement is off';
  end if;
  delete from public.rides where driver_id = v_rider;
  select * into v_row from public.admin_set_pilot_config('REQUIRE_DRIVER_VERIFICATION', 'true'::jsonb);

  -- 9. UPDATES TO EXISTING RIDES ARE NEVER BLOCKED (INSERT-only gate)
  perform _set_auth(v_driver);
  execute 'set role authenticated';
  begin
    update public.rides
    set departure_time = timezone('utc', now()) + interval '2 days'
    where id = v_ride_active;
  exception when check_violation then
    raise exception 'FAIL: tightening requirements mid-pilot must not block updates to existing rides';
  end;
  execute 'reset role';
  update public.rides
  set departure_time = timezone('utc', now()) + interval '1 day'
  where id = v_ride_active;

  -- 10. DEV MOCK: self-service, clearly marked, refuses when disabled
  perform _set_auth(v_rider);
  select * into v_row from public.dev_mark_driver_verification('driving_license', 'verified');
  if v_row is null then
    raise exception 'FAIL: dev_mark must return the upserted row';
  end if;
  if v_row.is_dev_mock is distinct from true then
    raise exception 'FAIL: dev_mark records must always be is_dev_mock = true';
  end if;
  if v_row.notes not like 'DEVELOPMENT ONLY%' then
    raise exception 'FAIL: dev_mark notes must begin with DEVELOPMENT ONLY, got %', v_row.notes;
  end if;

  -- Reset to Not Started via 'unverified'.
  select * into v_row from public.dev_mark_driver_verification('driving_license', 'unverified');
  if v_row is not null then
    raise exception 'FAIL: dev_mark unverified must delete the row';
  end if;
  v_count := _count_as_role('authenticated', 'select count(*) from public.get_driver_verification_items()');
  if v_count <> 0 then
    raise exception 'FAIL: Riley should have 0 items after reset, got %', v_count;
  end if;

  -- Dev mock refuses when the pilot disables it.
  perform _set_auth(v_driver);
  select * into v_row from public.admin_set_pilot_config('DEV_MOCK_VERIFICATION_ENABLED', 'false'::jsonb);
  perform _set_auth(v_rider);
  perform _expect_violation(
    'dev mock with config off',
    'select public.dev_mark_driver_verification(''driving_license'', ''verified'')'
  );
  v_count := (select count(*) from _check_failures);
  if v_count <> 0 then
    raise exception 'FAIL: dev mock must refuse when DEV_MOCK_VERIFICATION_ENABLED is false: %', (select string_agg(msg, '; ') from _check_failures);
  end if;
  perform _set_auth(v_driver);
  select * into v_row from public.admin_set_pilot_config('DEV_MOCK_VERIFICATION_ENABLED', 'true'::jsonb);

  -- 11. ADMIN SET: pilot admins only; manual (non-mock) records
  -- Riley cannot act as admin.
  perform _set_auth(v_rider);
  perform _expect_violation(
    'admin set as non-admin',
    'select public.admin_set_driver_verification(' || quote_literal(v_rider) || ', ''vehicle'', ''verified'')'
  );

  -- Dana (admin) sets Riley's vehicle via manual review.
  perform _set_auth(v_driver);
  select * into v_row from public.admin_set_driver_verification(
    v_rider, 'vehicle', 'verified', 'Manual review complete'
  );
  if v_row.is_dev_mock is distinct from false then
    raise exception 'FAIL: admin-set records must never be dev mocks';
  end if;
  if v_row.reviewed_by is distinct from v_driver then
    raise exception 'FAIL: admin-set record must record the reviewer';
  end if;

  -- Config writes are admin-only too.
  perform _set_auth(v_rider);
  perform _expect_violation(
    'admin config write as non-admin',
    'select public.admin_set_pilot_config(''REQUIRE_DRIVER_VERIFICATION'', ''false''::jsonb)'
  );

  -- 12. PRIVACY NET: public_profiles never leaks driver verification internals
  select string_agg('public_profiles.' || column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'public_profiles'
    and (column_name like '%verification%' or column_name in ('is_dev_mock', 'notes', 'provider_session_id'));
  if v_leaked is not null then
    raise exception 'FAIL: public_profiles leaks %', v_leaked;
  end if;

  -- 13. ENUM: exactly the four driver items
  select count(*) into v_enum_count
  from pg_enum e
  join pg_type t on t.oid = e.enumtypid
  where t.typname = 'driver_verification_type';
  if v_enum_count <> 4 then
    raise exception 'FAIL: driver_verification_type must have exactly 4 values, got %', v_enum_count;
  end if;

  -- 14. FINAL: no unexpected successes recorded
  v_count := (select count(*) from _check_failures);
  if v_count <> 0 then
    raise exception 'FAIL: unexpected successes: %', (select string_agg(msg, '; ') from _check_failures);
  end if;

  raise notice 'OK: all driver verification rules enforced.';
end $$;

rollback;
