-- Two-way ratings: edit window, moderation, and server-side aggregation.
--
-- Existing foundations (20250812120400_ratings.sql) already enforce:
--   * rating only after the ride is completed
--   * only the driver or an accepted rider can rate, and only the OTHER
--     participant on the ride can be rated (no self-rating)
--   * one rating per rater per ride (unique index)
--   * rating_avg / rating_count maintained on profiles by a trigger
--   * clients cannot write rating_avg / rating_count (protect trigger)
--
-- This migration adds:
--   * editable_until — ratings can be edited (score/comment) for a bounded
--     window (7 days from creation), then locked forever
--   * submit_rating / update_rating RPCs — the ONLY write paths for clients
--     (direct table writes are revoked)
--   * rating_reports + report_rating — the ratee can report an inappropriate
--     review (simple pilot moderation: one report per rating per reporter)
--   * resolve_rating_report — pilot admins dismiss or remove a report; a
--     REMOVED rating disappears from public display AND from the aggregates
--     (audit row is kept; nothing moderation-related is ever exposed)
--   * get_public_ratings — public "recent rating summary" rows (rater name,
--     score, comment, created_at) with removed ratings filtered out

-- ---------------------------------------------------------------------------
-- 1. Ratings: bounded edit window + updated_at
-- ---------------------------------------------------------------------------
alter table public.ratings
  add column editable_until timestamptz not null default (timezone('utc', now()) + interval '7 days'),
  add column updated_at timestamptz not null default timezone('utc', now());

comment on column public.ratings.editable_until is
  'Ratings can be edited until this instant, then locked. Managed by submit/update RPCs.';
comment on column public.ratings.updated_at is
  'Set on every edit. Aggregate fields are NOT stored here (they live on profiles).';

-- ---------------------------------------------------------------------------
-- 2. rating_reports — pilot moderation trail. No client policies at all.
-- ---------------------------------------------------------------------------
create table public.rating_reports (
  id uuid primary key default gen_random_uuid(),
  rating_id uuid not null references public.ratings (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null,
  status text not null default 'open',
  created_at timestamptz not null default timezone('utc', now()),
  resolved_at timestamptz,
  constraint rating_reports_status_valid check (status in ('open', 'dismissed', 'removed')),
  constraint rating_reports_reason_length check (char_length(reason) between 1 and 500)
);

comment on table public.rating_reports is
  'Pilot moderation trail. Rows are written via report_rating/resolve_rating_report '
  'only. NEVER exposed to clients — removed ratings are filtered out of public '
  'display and aggregates by the database.';

-- One report per rating per reporter
create unique index rating_reports_unique_per_reporter
  on public.rating_reports (rating_id, reporter_id);

create index rating_reports_rating_id_idx on public.rating_reports (rating_id);
create index rating_reports_open_idx on public.rating_reports (status)
  where status = 'open';

alter table public.rating_reports enable row level security;

-- ---------------------------------------------------------------------------
-- 3. Aggregation: exclude ratings removed by moderation
-- ---------------------------------------------------------------------------
create or replace function public.refresh_profile_rating_aggregates_for(p_user_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles p
  set
    rating_count = agg.cnt,
    rating_avg = case when agg.cnt = 0 then 0 else round(agg.avg_score::numeric, 2) end,
    updated_at = timezone('utc', now())
  from (
    select
      count(*)::integer as cnt,
      coalesce(avg(score), 0)::numeric as avg_score
    from public.ratings r
    where r.ratee_id = p_user_id
      and not exists (
        select 1 from public.rating_reports rp
        where rp.rating_id = r.id
          and rp.status = 'removed'
      )
  ) as agg
  where p.id = p_user_id;
$$;

create or replace function public.refresh_profile_rating_aggregates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_id uuid;
begin
  v_target_id := coalesce(new.ratee_id, old.ratee_id);
  perform public.refresh_profile_rating_aggregates_for(v_target_id);
  return coalesce(new, old);
end;
$$;

drop trigger ratings_refresh_aggregates on public.ratings;

create trigger ratings_refresh_aggregates
  after insert or update or delete on public.ratings
  for each row
  execute function public.refresh_profile_rating_aggregates();

-- ---------------------------------------------------------------------------
-- 4. submit_rating — the only write path for creating a rating
-- ---------------------------------------------------------------------------
create or replace function public.submit_rating(
  p_ride_id uuid,
  p_ratee_id uuid,
  p_score integer,
  p_comment text default null
)
returns public.ratings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_rating public.ratings;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_score < 1 or p_score > 5 then
    raise exception 'Rating score must be between 1 and 5'
      using errcode = 'check_violation';
  end if;

  if p_comment is not null and char_length(p_comment) > 1000 then
    raise exception 'Rating comment is too long (max 1000 characters)'
      using errcode = 'check_violation';
  end if;

  -- The ratings_validate trigger enforces completion + participation + no self.
  begin
    insert into public.ratings (ride_id, rater_id, ratee_id, score, comment)
    values (p_ride_id, v_user_id, p_ratee_id, p_score, nullif(trim(p_comment), ''))
    returning * into v_rating;
  exception when unique_violation then
    raise exception 'You have already rated this ride'
      using errcode = 'check_violation';
  end;

  return v_rating;
end;
$$;

comment on function public.submit_rating(uuid, uuid, integer, text) is
  'Create a rating for a completed ride. Enforced by trigger: completed ride '
  'only, participants only, no self-rating. One rating per rater per ride.';

-- ---------------------------------------------------------------------------
-- 5. update_rating — edit within the bounded window, then locked
-- ---------------------------------------------------------------------------
create or replace function public.update_rating(
  p_rating_id uuid,
  p_score integer,
  p_comment text default null
)
returns public.ratings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_rating public.ratings%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_score < 1 or p_score > 5 then
    raise exception 'Rating score must be between 1 and 5'
      using errcode = 'check_violation';
  end if;

  if p_comment is not null and char_length(p_comment) > 1000 then
    raise exception 'Rating comment is too long (max 1000 characters)'
      using errcode = 'check_violation';
  end if;

  select * into v_rating
  from public.ratings
  where id = p_rating_id
  for update;

  if v_rating.id is null then
    raise exception 'Rating not found' using errcode = 'foreign_key_violation';
  end if;

  if v_rating.rater_id <> v_user_id then
    raise exception 'Only the rater can edit this rating'
      using errcode = 'check_violation';
  end if;

  if v_rating.editable_until <= timezone('utc', now()) then
    raise exception 'The rating editing window has closed'
      using errcode = 'check_violation';
  end if;

  update public.ratings
  set score = p_score,
      comment = nullif(trim(p_comment), ''),
      updated_at = timezone('utc', now())
  where id = p_rating_id
  returning * into v_rating;

  return v_rating;
end;
$$;

comment on function public.update_rating(uuid, integer, text) is
  'Edit own rating while editable_until is in the future. Aggregates refresh '
  'automatically. After the window, ratings are locked forever.';

-- ---------------------------------------------------------------------------
-- 6. report_rating — the ratee reports an inappropriate review
-- ---------------------------------------------------------------------------
create or replace function public.report_rating(p_rating_id uuid, p_reason text)
returns public.rating_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_rating public.ratings%rowtype;
  v_report public.rating_reports%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_reason is null or char_length(trim(p_reason)) < 1 then
    raise exception 'Please provide a reason for the report'
      using errcode = 'check_violation';
  end if;

  if char_length(p_reason) > 500 then
    raise exception 'Report reason is too long (max 500 characters)'
      using errcode = 'check_violation';
  end if;

  select * into v_rating
  from public.ratings
  where id = p_rating_id;

  if v_rating.id is null then
    raise exception 'Rating not found' using errcode = 'foreign_key_violation';
  end if;

  -- Only the person the rating is ABOUT can report it.
  if v_rating.ratee_id <> v_user_id then
    raise exception 'Only the person rated can report this rating'
      using errcode = 'check_violation';
  end if;

  begin
    insert into public.rating_reports (rating_id, reporter_id, reason)
    values (p_rating_id, v_user_id, trim(p_reason))
    returning * into v_report;
  exception when unique_violation then
    raise exception 'You have already reported this rating'
      using errcode = 'check_violation';
  end;

  return v_report;
end;
$$;

comment on function public.report_rating(uuid, text) is
  'The ratee flags a rating as inappropriate. Pilot-simple: one report per '
  'rating per reporter; a pilot admin dismisses or removes it.';

-- ---------------------------------------------------------------------------
-- 7. resolve_rating_report — pilot admin moderation
-- ---------------------------------------------------------------------------
create or replace function public.resolve_rating_report(
  p_report_id uuid,
  p_status text
)
returns public.rating_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_report public.rating_reports%rowtype;
  v_ratee_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if not public.is_pilot_admin(v_user_id) then
    raise exception 'Only pilot admins can resolve reports'
      using errcode = 'insufficient_privilege';
  end if;

  if p_status not in ('dismissed', 'removed') then
    raise exception 'Status must be dismissed or removed'
      using errcode = 'check_violation';
  end if;

  select * into v_report
  from public.rating_reports
  where id = p_report_id
  for update;

  if v_report.id is null then
    raise exception 'Report not found' using errcode = 'foreign_key_violation';
  end if;

  select ratee_id into v_ratee_id
  from public.ratings
  where id = v_report.rating_id;

  update public.rating_reports
  set status = p_status,
      resolved_at = timezone('utc', now())
  where id = p_report_id
  returning * into v_report;

  -- A removed rating leaves the aggregates immediately; the audit row stays.
  if p_status = 'removed' and v_ratee_id is not null then
    perform public.refresh_profile_rating_aggregates_for(v_ratee_id);
  end if;

  return v_report;
end;
$$;

comment on function public.resolve_rating_report(uuid, text) is
  'Pilot admins mark a report dismissed (rating stays) or removed (rating '
  'hidden from display AND dropped from aggregates).';

-- ---------------------------------------------------------------------------
-- 8. get_public_ratings — safe public summaries, no moderation data
-- ---------------------------------------------------------------------------
create or replace function public.get_public_ratings(
  p_user_id uuid,
  p_limit integer default 10
)
returns table (
  rating_id uuid,
  rater_name text,
  score integer,
  comment text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_limit < 1 or p_limit > 50 then
    raise exception 'Limit must be between 1 and 50' using errcode = 'check_violation';
  end if;

  return query
    select r.id as rating_id, pp.full_name as rater_name, r.score, r.comment, r.created_at
    from public.ratings r
    join public.public_profiles pp on pp.id = r.rater_id
    where r.ratee_id = p_user_id
      and not exists (
        select 1 from public.rating_reports rp
        where rp.rating_id = r.id
          and rp.status = 'removed'
      )
    order by r.created_at desc
    limit p_limit;
end;
$$;

comment on function public.get_public_ratings(uuid, integer) is
  'Recent public rating summaries for a user: rating id (for reporting), rater '
  'name, score, comment, created_at only. Removed-by-moderation ratings are '
  'filtered out. NEVER returns report statuses, reporters, or any moderation '
  'metadata.';

-- ---------------------------------------------------------------------------
-- 9. Grants & RLS hardening
-- ---------------------------------------------------------------------------
-- Clients write ratings ONLY through the RPCs (edit window + validation).
revoke insert on public.ratings from authenticated;
revoke update, delete on public.ratings from authenticated;

-- rating_reports: deny all to clients (no grants = locked), service_role only
revoke all on public.rating_reports from anon, authenticated;
grant all on public.rating_reports to service_role;

revoke all on function public.submit_rating(uuid, uuid, integer, text) from public;
grant execute on function public.submit_rating(uuid, uuid, integer, text) to authenticated;

revoke all on function public.update_rating(uuid, integer, text) from public;
grant execute on function public.update_rating(uuid, integer, text) to authenticated;

revoke all on function public.report_rating(uuid, text) from public;
grant execute on function public.report_rating(uuid, text) to authenticated;

revoke all on function public.resolve_rating_report(uuid, text) from public;
grant execute on function public.resolve_rating_report(uuid, text) to authenticated;

revoke all on function public.get_public_ratings(uuid, integer) from public;
grant execute on function public.get_public_ratings(uuid, integer) to authenticated;

revoke all on function public.refresh_profile_rating_aggregates_for(uuid) from public;