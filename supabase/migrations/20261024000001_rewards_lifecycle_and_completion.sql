-- GreenCommute server-authoritative rewards, cancellation audit, no-show review,
-- completion evidence, and achievement notifications.

create table if not exists public.point_rules (
  code text primary key,
  points integer not null check (points between 0 and 10000),
  enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.point_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_type text not null,
  source_id uuid,
  points integer not null check (points >= 0),
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, idempotency_key)
);

create index if not exists point_ledger_org_user_created_idx
  on public.point_ledger (organization_id, user_id, created_at desc);

create table if not exists public.badges (
  code text primary key,
  name text not null,
  description text not null,
  threshold integer not null check (threshold > 0),
  enabled boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  badge_code text not null references public.badges (code) on delete restrict,
  earned_at timestamptz not null default timezone('utc', now()),
  unique (user_id, organization_id, badge_code)
);

create table if not exists public.sustainability_challenges (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  name text not null,
  description text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  target_type text not null check (target_type in ('completed_shared_rides', 'passenger_km', 'points')),
  target_value numeric(12, 2) not null check (target_value > 0),
  points integer not null default 0 check (points >= 0),
  enabled boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  check (ends_at > starts_at)
);

create index if not exists sustainability_challenges_scope_time_idx
  on public.sustainability_challenges (organization_id, starts_at, ends_at);

create table if not exists public.challenge_participation (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.sustainability_challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  progress numeric(12, 2) not null default 0 check (progress >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (challenge_id, user_id)
);

create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  name text not null,
  description text not null,
  points_cost integer not null check (points_cost > 0),
  inventory integer check (inventory is null or inventory >= 0),
  redemption_instructions text,
  enabled boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references public.rewards (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  points_spent integer not null check (points_spent > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'fulfilled', 'rejected', 'cancelled')),
  idempotency_key text not null unique,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create or replace function public.redeem_reward(
  p_reward_id uuid,
  p_idempotency_key text
)
returns public.reward_redemptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_org uuid;
  v_reward public.rewards%rowtype;
  v_existing public.reward_redemptions%rowtype;
  v_earned integer;
  v_spent integer;
  v_row public.reward_redemptions%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 8 then
    raise exception 'A valid redemption idempotency key is required' using errcode = '22023';
  end if;
  select * into v_existing from public.reward_redemptions where idempotency_key = btrim(p_idempotency_key);
  if v_existing.id is not null then return v_existing; end if;
  select organization_id into v_org from public.profiles where id = v_user;
  select * into v_reward from public.rewards where id = p_reward_id for update;
  if v_reward.id is null or not v_reward.enabled then
    raise exception 'Reward is not available' using errcode = 'P0002';
  end if;
  if v_reward.organization_id is not null and v_reward.organization_id is distinct from v_org then
    raise exception 'Reward is outside your organization' using errcode = '42501';
  end if;
  if v_reward.inventory is not null and v_reward.inventory < 1 then
    raise exception 'Reward is out of stock' using errcode = 'check_violation';
  end if;
  perform pg_advisory_xact_lock(hashtext(format('reward:%s:user:%s', p_reward_id, v_user)));
  select coalesce(sum(points), 0)::integer into v_earned
  from public.point_ledger
  where user_id = v_user and (v_org is null or organization_id = v_org);
  select coalesce(sum(points_spent), 0)::integer into v_spent
  from public.reward_redemptions
  where user_id = v_user and status in ('pending', 'approved', 'fulfilled');
  if v_earned - v_spent < v_reward.points_cost then
    raise exception 'You do not have enough points for this reward' using errcode = 'check_violation';
  end if;
  begin
    insert into public.reward_redemptions (
      reward_id, user_id, organization_id, points_spent, idempotency_key
    ) values (
      p_reward_id, v_user, coalesce(v_reward.organization_id, v_org), v_reward.points_cost, btrim(p_idempotency_key)
    ) returning * into v_row;
  exception when unique_violation then
    select * into v_row from public.reward_redemptions where idempotency_key = btrim(p_idempotency_key);
    return v_row;
  end;
  if v_reward.inventory is not null then
    update public.rewards set inventory = inventory - 1, updated_at = timezone('utc', now())
    where id = p_reward_id and inventory > 0;
  end if;
  return v_row;
end;
$$;

create index if not exists reward_redemptions_user_created_idx
  on public.reward_redemptions (user_id, created_at desc);

insert into public.point_rules (code, points)
values ('completed_shared_ride', 10)
on conflict (code) do nothing;

insert into public.badges (code, name, description, threshold)
values
  ('first_shared_ride', 'First shared ride', 'Completed your first eligible shared ride.', 1),
  ('shared_commuter_5', 'Shared commuter', 'Completed five eligible shared rides.', 5),
  ('shared_commuter_25', 'Carpool champion', 'Completed twenty-five eligible shared rides.', 25)
on conflict (code) do nothing;

alter table public.notification_preferences
  add column if not exists achievements boolean not null default true;

alter table public.app_notifications drop constraint if exists app_notifications_type_check;
alter table public.app_notifications add constraint app_notifications_type_check
  check (type in (
    'request_received', 'request_accepted', 'request_rejected', 'request_cancelled',
    'ride_cancelled', 'ride_reminder', 'ride_completed', 'rating_reminder',
    'achievement_earned', 'safe_arrival_pending', 'safe_arrival_confirmed'
  ));

create or replace function public.notification_pref_for_type(p_type text)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_type
    when 'request_received' then 'ride_requests'
    when 'request_accepted' then 'request_updates'
    when 'request_rejected' then 'request_updates'
    when 'request_cancelled' then 'request_updates'
    when 'ride_cancelled' then 'ride_cancellations'
    when 'ride_reminder' then 'ride_reminders'
    when 'ride_completed' then 'ride_completions'
    when 'rating_reminder' then 'ratings'
    when 'achievement_earned' then 'achievements'
    when 'safe_arrival_pending' then 'ride_completions'
    when 'safe_arrival_confirmed' then 'ride_completions'
    else null
  end;
$$;

create or replace function public.notify_user(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_ride_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pref text := public.notification_pref_for_type(p_type);
  v_enabled boolean := true;
begin
  if p_user_id is null then return; end if;

  insert into public.notification_preferences (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  if v_pref is not null then
    execute format('select %I from public.notification_preferences where user_id = $1', v_pref)
      into v_enabled using p_user_id;
    if not coalesce(v_enabled, true) then return; end if;
  end if;

  begin
    insert into public.app_notifications (user_id, type, title, body, ride_id)
    values (p_user_id, p_type, p_title, p_body, p_ride_id);
  exception when unique_violation then
    if p_type in ('ride_reminder', 'rating_reminder', 'achievement_earned', 'safe_arrival_confirmed') then
      return;
    end if;
    raise;
  end;

  insert into public.push_queue (
    user_id, token, platform, title, body, data, idempotency_key
  )
  select
    p_user_id,
    t.token,
    t.platform,
    p_title,
    p_body,
    jsonb_build_object('type', p_type, 'rideId', p_ride_id),
    format('%s:%s:%s:%s', p_user_id, coalesce(p_ride_id::text, 'none'), p_type, md5(t.token))
  from public.push_tokens t
  where t.user_id = p_user_id and t.revoked_at is null
  on conflict (idempotency_key) do nothing;
end;
$$;

drop function if exists public.set_notification_preferences(boolean, boolean, boolean, boolean, boolean, boolean);
create or replace function public.set_notification_preferences(
  p_ride_requests boolean default true,
  p_request_updates boolean default true,
  p_ride_cancellations boolean default true,
  p_ride_reminders boolean default true,
  p_ride_completions boolean default true,
  p_ratings boolean default true,
  p_achievements boolean default true
)
returns public.notification_preferences
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_row public.notification_preferences%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  insert into public.notification_preferences (
    user_id, ride_requests, request_updates, ride_cancellations,
    ride_reminders, ride_completions, ratings, achievements
  ) values (
    v_user_id, p_ride_requests, p_request_updates, p_ride_cancellations,
    p_ride_reminders, p_ride_completions, p_ratings, p_achievements
  ) on conflict (user_id) do update set
    ride_requests = excluded.ride_requests,
    request_updates = excluded.request_updates,
    ride_cancellations = excluded.ride_cancellations,
    ride_reminders = excluded.ride_reminders,
    ride_completions = excluded.ride_completions,
    ratings = excluded.ratings,
    achievements = excluded.achievements,
    updated_at = timezone('utc', now())
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.set_notification_preferences(boolean, boolean, boolean, boolean, boolean, boolean, boolean) from public;
grant execute on function public.set_notification_preferences(boolean, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;

create or replace function public.award_completed_ride_points(p_ride_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides%rowtype;
  v_points integer;
  v_user uuid;
  v_total integer;
  v_badge record;
  v_added integer := 0;
begin
  select * into v_ride from public.rides where id = p_ride_id;
  if v_ride.id is null or v_ride.status <> 'completed' then return 0; end if;

  select pr.points into v_points
  from public.point_rules pr
  where pr.code = 'completed_shared_ride' and pr.enabled;
  if v_points is null then return 0; end if;

  for v_user in
    select v_ride.driver_id
    union
    select rr.rider_id
    from public.ride_requests rr
    where rr.ride_id = p_ride_id and rr.status = 'accepted'
  loop
    if (select count(*) from public.ride_requests where ride_id = p_ride_id and status = 'accepted') < 1 then
      continue;
    end if;
    insert into public.point_ledger (
      user_id, organization_id, event_type, source_id, points, idempotency_key, metadata
    ) values (
      v_user, v_ride.organization_id, 'completed_shared_ride', p_ride_id, v_points,
      format('completed_shared_ride:%s:%s', p_ride_id, v_user),
      jsonb_build_object('ride_id', p_ride_id, 'verified_completion', true)
    ) on conflict (user_id, idempotency_key) do nothing;
    if found then v_added := v_added + 1; end if;

    select coalesce(sum(pl.points), 0)::integer into v_total
    from public.point_ledger pl
    where pl.user_id = v_user and pl.organization_id = v_ride.organization_id;

    for v_badge in select * from public.badges where enabled and threshold <= (
      select count(*) from public.point_ledger pl2
      where pl2.user_id = v_user
        and pl2.organization_id = v_ride.organization_id
        and pl2.event_type = 'completed_shared_ride'
    )
    loop
      insert into public.user_badges (user_id, organization_id, badge_code)
      values (v_user, v_ride.organization_id, v_badge.code)
      on conflict (user_id, organization_id, badge_code) do nothing;
      if found then
        perform public.notify_user(
          v_user,
          'achievement_earned',
          'New GreenCommute achievement',
          format('You earned the %s badge.', v_badge.name),
          p_ride_id
        );
      end if;
    end loop;
  end loop;
  return v_added;
end;
$$;

create or replace function public.award_completed_ride_points_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed' and old.status is distinct from new.status then
    perform public.award_completed_ride_points(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists rides_award_completed_points on public.rides;
create trigger rides_award_completed_points
  after update of status on public.rides
  for each row execute function public.award_completed_ride_points_trigger();

create or replace function public.record_ride_cancellation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_type text := 'system';
begin
  if auth.uid() = new.driver_id then
    v_actor_type := 'driver';
  elsif public.is_moderator() then
    v_actor_type := 'admin';
  end if;
  if new.status = 'cancelled' and old.status is distinct from new.status then
    insert into public.ride_cancellations (
      ride_id, organization_id, actor_id, actor_type, idempotency_key
    ) values (
      new.id, new.organization_id, auth.uid(), v_actor_type, format('ride:%s:cancelled', new.id)
    ) on conflict (idempotency_key) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists rides_record_cancellation on public.rides;
create trigger rides_record_cancellation
  after update of status on public.rides
  for each row execute function public.record_ride_cancellation();

create or replace function public.record_request_cancellation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
begin
  if new.status = 'cancelled' and old.status is distinct from new.status then
    select organization_id into v_org from public.rides where id = new.ride_id;
    insert into public.ride_cancellations (
      request_id, organization_id, actor_id, actor_type, idempotency_key
    ) values (
      new.id, v_org, auth.uid(), 'rider', format('request:%s:cancelled', new.id)
    ) on conflict (idempotency_key) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists ride_requests_record_cancellation on public.ride_requests;
create trigger ride_requests_record_cancellation
  after update of status on public.ride_requests
  for each row execute function public.record_request_cancellation();

create or replace function public.open_no_show_dispute(
  p_ride_id uuid,
  p_subject_user_id uuid,
  p_evidence jsonb default '{}'::jsonb
)
returns public.no_show_disputes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_ride public.rides%rowtype;
  v_row public.no_show_disputes%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select * into v_ride from public.rides where id = p_ride_id;
  if v_ride.id is null then raise exception 'Ride not found' using errcode = 'P0002'; end if;
  if v_ride.driver_id <> v_user and not public.is_accepted_ride_rider(p_ride_id) then
    raise exception 'Only verified participants can open a no-show dispute' using errcode = '42501';
  end if;
  if p_subject_user_id = v_user then
    raise exception 'A participant cannot report themselves' using errcode = '22023';
  end if;
  if p_subject_user_id <> v_ride.driver_id and not exists (
    select 1 from public.ride_requests rr
    where rr.ride_id = p_ride_id and rr.rider_id = p_subject_user_id and rr.status = 'accepted'
  ) then
    raise exception 'The subject must be a verified participant on this ride' using errcode = '42501';
  end if;
  if v_ride.status not in ('active', 'in_progress', 'completed') then
    raise exception 'This ride cannot be disputed' using errcode = 'check_violation';
  end if;
  insert into public.no_show_disputes (
    ride_id, organization_id, opened_by, subject_user_id, evidence
  ) values (
    p_ride_id, v_ride.organization_id, v_user, p_subject_user_id, coalesce(p_evidence, '{}'::jsonb)
  ) returning * into v_row;
  return v_row;
exception when unique_violation then
  raise exception 'This no-show dispute was already submitted' using errcode = 'check_violation';
end;
$$;

create or replace function public.record_trip_completion_evidence(
  p_ride_id uuid,
  p_evidence_type text,
  p_evidence jsonb default '{}'::jsonb
)
returns public.trip_completion_evidence
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_ride public.rides%rowtype;
  v_row public.trip_completion_evidence%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if p_evidence_type not in ('driver_confirmation', 'rider_confirmation', 'location_estimate') then
    raise exception 'Unsupported completion evidence type' using errcode = '22023';
  end if;
  select * into v_ride from public.rides where id = p_ride_id;
  if v_ride.id is null then raise exception 'Ride not found' using errcode = 'P0002'; end if;
  if v_ride.driver_id <> v_user and not public.is_accepted_ride_rider(p_ride_id) then
    raise exception 'Only verified participants can record completion evidence' using errcode = '42501';
  end if;
  insert into public.trip_completion_evidence (ride_id, user_id, evidence_type, evidence, verified)
  values (p_ride_id, v_user, p_evidence_type, coalesce(p_evidence, '{}'::jsonb), p_evidence_type <> 'location_estimate')
  on conflict (ride_id, user_id, evidence_type) do update set
    evidence = excluded.evidence,
    verified = excluded.verified
  returning * into v_row;
  return v_row;
end;
$$;

alter table public.point_rules enable row level security;
alter table public.point_ledger enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
alter table public.sustainability_challenges enable row level security;
alter table public.challenge_participation enable row level security;
alter table public.rewards enable row level security;
alter table public.reward_redemptions enable row level security;

drop policy if exists point_rules_select_authenticated on public.point_rules;
create policy point_rules_select_authenticated on public.point_rules
  for select to authenticated using (true);
drop policy if exists point_ledger_select_own on public.point_ledger;
create policy point_ledger_select_own on public.point_ledger
  for select to authenticated using (user_id = auth.uid());
drop policy if exists badges_select_authenticated on public.badges;
create policy badges_select_authenticated on public.badges
  for select to authenticated using (enabled);
drop policy if exists user_badges_select_own on public.user_badges;
create policy user_badges_select_own on public.user_badges
  for select to authenticated using (user_id = auth.uid());
drop policy if exists challenges_select_org on public.sustainability_challenges;
create policy challenges_select_org on public.sustainability_challenges
  for select to authenticated using (
    organization_id is null or organization_id = (select p.organization_id from public.profiles p where p.id = auth.uid())
  );
drop policy if exists challenge_participation_select_own on public.challenge_participation;
create policy challenge_participation_select_own on public.challenge_participation
  for select to authenticated using (user_id = auth.uid());
drop policy if exists rewards_select_org on public.rewards;
create policy rewards_select_org on public.rewards
  for select to authenticated using (
    organization_id is null or organization_id = (select p.organization_id from public.profiles p where p.id = auth.uid())
  );
drop policy if exists reward_redemptions_select_own on public.reward_redemptions;
create policy reward_redemptions_select_own on public.reward_redemptions
  for select to authenticated using (user_id = auth.uid());

grant select on public.point_rules, public.point_ledger, public.badges, public.user_badges to authenticated;
grant select on public.sustainability_challenges, public.challenge_participation, public.rewards, public.reward_redemptions to authenticated;
grant execute on function public.open_no_show_dispute(uuid, uuid, jsonb) to authenticated;
grant execute on function public.record_trip_completion_evidence(uuid, text, jsonb) to authenticated;
grant execute on function public.redeem_reward(uuid, text) to authenticated;
revoke all on function public.award_completed_ride_points(uuid) from public;
grant execute on function public.award_completed_ride_points(uuid) to service_role;
grant all on all tables in schema public to service_role;
