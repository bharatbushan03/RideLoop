-- Privacy-conscious pilot analytics
--
-- Product events are stored as pseudonymous rows: an opaque user UUID (no
-- names, contacts, routes, or free-text input) plus a tiny typed property
-- payload. Aggregate dashboards read via the admin_pilot_analytics RPC only.
-- Regular clients can insert their own events but can NEVER select them.

-- ---------------------------------------------------------------------------
-- 1. analytics_events table
-- ---------------------------------------------------------------------------
create table public.analytics_events (
  id bigint generated always as identity primary key,
  event_name text not null,
  user_id uuid references public.profiles (id) on delete set null,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint analytics_events_name_valid check (
    event_name in (
      'signup_started',
      'signup_completed',
      'verification_started',
      'verification_completed',
      'ride_posted',
      'ride_search',
      'ride_viewed',
      'ride_request_created',
      'ride_request_accepted',
      'ride_request_rejected',
      'ride_cancelled',
      'ride_completed',
      'rating_submitted'
    )
  )
);

comment on table public.analytics_events is
  'Pseudonymous product events for pilot analytics. No PII: user_id is an
  opaque UUID, properties are a documented allowlist of non-identifying
  attributes. Events are invisible to clients (insert-only under RLS).';
comment on column public.analytics_events.event_name is
  'One of the 13 allowlisted pilot events (see constraint).';
comment on column public.analytics_events.user_id is
  'Pseudonymous actor. Null before signup (e.g. signup_started) or after a
  profile is deleted (on delete set null keeps aggregates intact).';
comment on column public.analytics_events.properties is
  'Typed, allowlisted attributes only — never free text, route labels,
  addresses, contact details, or counterpart identifiers.';

create index analytics_events_name_time_idx
  on public.analytics_events (event_name, created_at);
create index analytics_events_user_time_idx
  on public.analytics_events (user_id, created_at);

alter table public.analytics_events enable row level security;

-- Clients may append their own events (user_id must be their own or null for
-- pre-auth events such as signup_started). There is deliberately NO select
-- policy: only service_role (and the security-definer admin RPC) can read.
create policy analytics_events_insert_own
  on public.analytics_events
  for insert
  to authenticated
  with check (user_id is null or user_id = auth.uid());

grant insert on public.analytics_events to authenticated;
grant all on public.analytics_events to service_role;

-- ---------------------------------------------------------------------------
-- 2. Server-tracked events: identity verification lifecycle
-- ---------------------------------------------------------------------------
-- verification_started / verification_completed happen when an admin reviews
-- the manual provider queue, so the actor's device is not involved. Capture
-- them from the source of truth (identity_verifications) instead.
create or replace function public.analytics_track_verification_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event text;
  v_user_id uuid;
begin
  v_user_id := coalesce(new.user_id, old.user_id);

  if tg_op = 'INSERT' then
    v_event := 'verification_started';
  elsif tg_op = 'UPDATE'
    and new.status = 'verified'
    and new.status is distinct from old.status
  then
    v_event := 'verification_completed';
  end if;

  if v_event is not null and v_user_id is not null then
    insert into public.analytics_events (event_name, user_id, properties)
    values (
      v_event,
      v_user_id,
      jsonb_build_object('provider', new.provider)
    );
  end if;

  return coalesce(new, old);
end;
$$;

comment on function public.analytics_track_verification_event() is
  'Server-side event capture for identity verification start/approval —
  fires from identity_verifications triggers, bypassing client RLS as the
  table owner. Properties carry only the provider name.';

create trigger analytics_track_verification
  after insert or update of status on public.identity_verifications
  for each row
  execute function public.analytics_track_verification_event();

-- ---------------------------------------------------------------------------
-- 3. Admin RPC: pilot analytics dashboard
-- ---------------------------------------------------------------------------
-- One call returns the full pilot dashboard for a period. Period bounds are
-- optional; null means unbounded. Aggregates only — no row-level data and no
-- personal information is ever returned.
create or replace function public.admin_pilot_analytics(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_from timestamptz := coalesce(p_from, '-infinity'::timestamptz);
  v_to timestamptz := coalesce(p_to, 'infinity'::timestamptz);
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'period', jsonb_build_object(
      'from', case when p_from is null then null else to_char(p_from, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
      'to', case when p_to is null then null else to_char(p_to, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end
    ),
    'registered_users', (select count(*) from public.profiles
      where created_at >= v_from and created_at < v_to),
    'verified_users', (select count(*) from public.profiles
      where verification_status = 'verified'
        and created_at >= v_from and created_at < v_to),
    'active_drivers', (select count(distinct driver_id) from public.rides
      where created_at >= v_from and created_at < v_to),
    'active_riders', (select count(distinct user_id) from public.analytics_events
      where event_name in ('ride_search', 'ride_request_created')
        and created_at >= v_from and created_at < v_to),
    'rides_posted', (select count(*) from public.rides
      where created_at >= v_from and created_at < v_to),
    'ride_requests', (select count(*) from public.ride_requests
      where created_at >= v_from and created_at < v_to),
    'successful_matches', (select count(*) from public.ride_requests
      where status = 'accepted'
        and created_at >= v_from and created_at < v_to),
    'completed_rides', (select count(*) from public.rides
      where status = 'completed'
        and created_at >= v_from and created_at < v_to),
    'cancellation_rate', (select
      case when cancelled + completed = 0 then null
           else round(cancelled::numeric / (cancelled + completed), 4)
      end
      from (
        select
          count(*) filter (where status = 'cancelled') as cancelled,
          count(*) filter (where status = 'completed') as completed
        from public.rides
        where created_at >= v_from and created_at < v_to
      ) as t),
    'average_rating', (select
      case when count(*) = 0 then null else round(avg(score)::numeric, 2) end
      from public.ratings r
      where r.created_at >= v_from and r.created_at < v_to
        and not exists (
          select 1 from public.rating_reports rp
          where rp.rating_id = r.id and rp.status = 'removed'
        )),
    'repeat_users', (select count(*) from (
        select user_id
        from (
          select driver_id as user_id, id as ride_id from public.rides
          where created_at >= v_from and created_at < v_to
          union
          select rider_id as user_id, ride_id from public.ride_requests
          where status = 'accepted'
            and created_at >= v_from and created_at < v_to
        ) as participations
        group by user_id
        having count(distinct ride_id) >= 2
      ) as repeaters),
    'driver_supply', (select count(distinct driver_id) from public.rides
      where status = 'active'
        and created_at >= v_from and created_at < v_to),
    'rider_demand', (select count(distinct rider_id) from public.ride_requests
      where status in ('pending', 'accepted')
        and created_at >= v_from and created_at < v_to),
    'events', (select coalesce(
        jsonb_object_agg(event_name, count) filter (where event_name is not null),
        '{}'::jsonb
      )
      from (
        select event_name, count(*)::integer as count
        from public.analytics_events
        where created_at >= v_from and created_at < v_to
        group by event_name
      ) as e)
  ) into v_result;

  return v_result;
end;
$$;

comment on function public.admin_pilot_analytics(timestamptz, timestamptz) is
  'Admin-only: aggregate pilot analytics for a period (null bounds = all
  time). Returns counts and rates only — never individual users, events, or
  personal data. Definitions in docs/analytics.md.';

revoke all on function public.admin_pilot_analytics(timestamptz, timestamptz) from public;
grant execute on function public.admin_pilot_analytics(timestamptz, timestamptz) to authenticated;