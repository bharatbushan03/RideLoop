-- GreenCommute: two-way ratings verification script.
--
-- Asserts the rating system end to end (requires FRESH seed, `supabase db reset`):
--   * driver rates rider / rider rates driver after completion (two-way)
--   * aggregation: rating_avg / rating_count maintained by the database
--   * rule violations: self-rating, before completion, non-participants,
--     duplicates, out-of-range scores, oversized comments
--   * clients cannot write ratings directly (RPCs only) nor tamper with
--     rating_avg / rating_count on profiles
--   * bounded edit window: updates work inside, are locked after, and only
--     for the rater; aggregates refresh on edit
--   * reporting: only the ratee can report; one report per rating; reasons
--     validated
  --   * moderation: only staff dismiss/remove; removed ratings vanish from
  --     public summaries AND from the aggregates; nothing moderation-related is
  --     exposed to clients
--
-- Run:
--   psql "$DATABASE_URL" -f scripts/verify-ratings.sql
--
-- Expected output: "OK: all rating rules enforced." then ROLLBACK.

begin;

-- ---------------------------------------------------------------------------
-- 1. Harness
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
  v_driver uuid := '11111111-1111-1111-1111-111111111111'; -- Dana Driver (verified, pilot admin)
  v_rider uuid := '22222222-2222-2222-2222-222222222222';  -- Riley Rider (active)
  v_both uuid := '33333333-3333-3333-3333-333333333333';   -- Alex Both (moderator)
  v_ride uuid;
  v_req uuid;
  v_rating_riley uuid;
  v_rating_driver uuid;
  v_rating_alex uuid;
  v_report1 uuid;
  v_report2 uuid;
  v_score integer;
  v_avg numeric;
  v_count integer;
  v_seen integer;
begin
  -- 2. Fresh completed ride with two accepted participants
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
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');
  perform _set_auth(v_both);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');
  perform public.complete_ride(v_ride);

  -- 3. TWO-WAY RATING: driver rates rider, rider rates driver
  perform _set_auth(v_driver);
  select (public.submit_rating(v_ride, v_rider, 5, 'Great passenger — easy to coordinate.')).id
    into v_rating_riley;
  if v_rating_riley is null then
    raise exception 'FAIL: submit_rating should return the new rating row';
  end if;

  perform _set_auth(v_rider);
  select (public.submit_rating(v_ride, v_driver, 4, 'Smooth and on time.')).id
    into v_rating_driver;
  if v_rating_driver is null then
    raise exception 'FAIL: rider should be able to rate the driver';
  end if;

  -- 4. AGGREGATION is maintained by the database
  select rating_count, rating_avg into v_count, v_avg
  from public.profiles where id = v_rider;
  -- seed: 1 (driver 4★ on the completed seed ride) + this ride's 5★
  if v_count <> 2 or v_avg <> 4.50 then
    raise exception 'FAIL: rider aggregate should be 2 ratings / 4.50, got % / %', v_count, v_avg;
  end if;

  select rating_count into v_count from public.profiles where id = v_driver;
  -- seed: 1 (rider 5★ on seed ride) + this ride's 4★
  if v_count <> 2 then
    raise exception 'FAIL: driver aggregate should be 2 ratings, got %', v_count;
  end if;

  -- 5. RULE VIOLATIONS
  perform _set_auth(v_driver);
  perform _expect_violation(
    'self-rating',
    format('select public.submit_rating(%L, %L, 5, null)', v_ride, v_driver)
  );
  perform _expect_violation(
    'score below range',
    format('select public.submit_rating(%L, %L, 0, null)', v_ride, v_rider)
  );
  perform _expect_violation(
    'score above range',
    format('select public.submit_rating(%L, %L, 6, null)', v_ride, v_rider)
  );
  perform _expect_violation(
    'comment too long',
    format('select public.submit_rating(%L, %L, 4, %L)', v_ride, v_rider, repeat('x', 1001))
  );
  perform _expect_violation(
    'duplicate rating',
    format('select public.submit_rating(%L, %L, 3, null)', v_ride, v_rider)
  );

  -- rating before completion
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
  perform _expect_violation(
    'rating before completion',
    format('select public.submit_rating(%L, %L, 5, null)', v_ride, v_rider)
  );

  -- non-participant tries to rate
  perform _set_auth(v_both);
  perform _expect_violation(
    'non-participant rating',
    format('select public.submit_rating(%L, %L, 5, null)', v_ride, v_rider)
  );
  perform _set_auth(v_driver);
  perform _expect_violation(
    'rating a non-participant ratee',
    format('select public.submit_rating(%L, %L, 5, null)', v_ride, v_both)
  );

  -- 6. CLIENTS CANNOT WRITE RATINGS DIRECTLY (RPC-only)
  perform _expect_violation(
    'direct insert blocked',
    format(
      'set role authenticated; insert into public.ratings (ride_id, rater_id, ratee_id, score) values (%L, %L, %L, 5); reset role;',
      v_ride, v_driver, v_rider
    )
  );

  -- 7. CLIENTS CANNOT TAMPER WITH AGGREGATES (update succeeds, values restored)
  execute 'set role authenticated; update public.profiles set rating_avg = 5, rating_count = 999 where id = ' || quote_literal(v_both) || '; reset role;';
  select rating_count into v_count from public.profiles where id = v_both;
  if v_count <> 0 then
    raise exception 'FAIL: clients must not be able to manipulate rating aggregates, got %', v_count;
  end if;

  -- 8. BOUNDED EDIT WINDOW: edit works, refreshes aggregates, then locks.
  --    Alex is a clean ratee (no seed ratings): exactly 1 rating → avg = score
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

  perform _set_auth(v_both);
  select (public.request_ride(v_ride)).id into v_req;
  perform _set_auth(v_driver);
  perform public.respond_ride_request(v_req, 'accepted');
  perform public.complete_ride(v_ride);

  select (public.submit_rating(v_ride, v_both, 3, 'Fine.')).id into v_rating_alex;

  select rating_avg into v_avg from public.profiles where id = v_both;
  if v_avg <> 3.00 then
    raise exception 'FAIL: fresh ratee aggregate should be 3.00, got %', v_avg;
  end if;

  select (public.update_rating(v_rating_alex, 4, 'Actually great.')).score into v_score;
  if v_score <> 4 then
    raise exception 'FAIL: in-window edit should succeed, got %', v_score;
  end if;

  select rating_avg into v_avg from public.profiles where id = v_both;
  if v_avg <> 4.00 then
    raise exception 'FAIL: aggregate should refresh after edit, got %', v_avg;
  end if;

  -- only the rater can edit
  perform _set_auth(v_both);
  perform _expect_violation(
    'editing someone else''s rating',
    format('select public.update_rating(%L, 5, null)', v_rating_alex)
  );

  -- window closes
  update public.ratings
  set editable_until = timezone('utc', now()) - interval '1 second'
  where id = v_rating_alex;

  perform _set_auth(v_driver);
  perform _expect_violation(
    'edit after window closed',
    format('select public.update_rating(%L, 5, null)', v_rating_alex)
  );

  -- 9. REPORTING: only the ratee, one report per rating, reasons validated
  perform _set_auth(v_both);
  select (public.report_rating(v_rating_alex, 'Unfair rating for a cancelled trip')).id
    into v_report1;
  if v_report1 is null then
    raise exception 'FAIL: ratee should be able to report a rating about them';
  end if;

  -- the RATER of a rating is not the ratee → cannot report it
  perform _set_auth(v_driver);
  perform _expect_violation(
    'non-ratee reporting',
    format('select public.report_rating(%L, %L)', v_rating_alex, 'not about me')
  );
  perform _set_auth(v_both);
  perform _expect_violation(
    'duplicate report',
    format('select public.report_rating(%L, %L)', v_rating_alex, 'again')
  );
  perform _expect_violation(
    'empty report reason',
    format('select public.report_rating(%L, %L)', v_rating_alex, '   ')
  );
  perform _expect_violation(
    'oversized report reason',
    format('select public.report_rating(%L, %L)', v_rating_alex, repeat('z', 501))
  );

  -- 10. PUBLIC SUMMARIES: open reports do NOT hide ratings
  select count(*) into v_seen
  from public.get_public_ratings(v_both);
  if v_seen <> 1 then
    raise exception 'FAIL: an open report must not hide the rating, got % rows', v_seen;
  end if;

  select count(*) into v_seen
  from public.get_public_ratings(v_both)
  where rater_name = 'Dana Driver' and score = 4 and rating_id = v_rating_alex;
  if v_seen <> 1 then
    raise exception 'FAIL: public summary should include rater name, score and rating id';
  end if;

  -- 11. MODERATION: plain users cannot resolve; staff can dismiss or remove
  perform _set_auth(v_rider);
  perform _expect_violation(
    'non-staff resolve',
    format('select public.resolve_rating_report(%L, %L)', v_report1, 'dismissed')
  );

  perform _set_auth(v_driver); -- Dana is a pilot admin in the seed
  perform _expect_violation(
    'resolve with invalid status',
    format('select public.resolve_rating_report(%L, %L)', v_report1, 'open')
  );

  -- dismissed → rating stays visible
  perform public.resolve_rating_report(v_report1, 'dismissed');
  select count(*) into v_seen from public.get_public_ratings(v_both);
  if v_seen <> 1 then
    raise exception 'FAIL: dismissed report should keep the rating visible, got %', v_seen;
  end if;

  -- removed → rating disappears from summaries AND from the aggregate.
  -- (Riley→driver rating on the first ride: ratee is the driver, who reports it.)
  perform _set_auth(v_driver);
  select (public.report_rating(v_rating_driver, 'Abusive comment')).id into v_report2;
  perform public.resolve_rating_report(v_report2, 'removed');

  select count(*) into v_seen from public.get_public_ratings(v_driver);
  -- seed: 1 (rider 5★) + this ride's 4★ − removed 4★ = 1
  if v_seen <> 1 then
    raise exception 'FAIL: removed rating must not appear in public summaries, got %', v_seen;
  end if;

  select rating_count, rating_avg into v_count, v_avg from public.profiles where id = v_driver;
  if v_count <> 1 or v_avg <> 5.00 then
    raise exception 'FAIL: removed rating must drop from aggregates, got % / %', v_count, v_avg;
  end if;

  -- the audit row survives (moderation keeps history, shows nothing to clients)
  select count(*) into v_count
  from public.ratings where id = v_rating_driver;
  if v_count <> 1 then
    raise exception 'FAIL: removed ratings should keep their audit row';
  end if;

  -- unrelated ratings stay untouched
  select count(*) into v_seen from public.get_public_ratings(v_rider);
  if v_seen <> 2 then
    raise exception 'FAIL: unrelated ratings must stay visible, got %', v_seen;
  end if;

  -- 12. PRIVACY: rating_reports has no client grants and is invisible via RLS
  select count(*) into v_count
  from information_schema.role_table_grants
  where grantee in ('anon', 'authenticated')
    and table_name = 'rating_reports';
  if v_count <> 0 then
    raise exception 'FAIL: clients must have zero grants on rating_reports';
  end if;

  -- 13. Report collected failures
  if exists (select 1 from _check_failures) then
    raise exception 'FAIL: %', (select string_agg(msg, '; ' order by msg) from _check_failures);
  end if;

  raise notice 'OK: all rating rules enforced.';
end $$;

rollback;
