-- GreenCommute real-time ride operations.
--
-- Additive migration. Existing rides, ride_requests, notification tables, RLS,
-- and lifecycle RPCs remain the source of truth. This migration adds:
--   * per-rider pickup points and pickup state
--   * one latest live-location row per ride
--   * durable, idempotent scheduled notification jobs/events
--   * server-authoritative location/geofence and pickup confirmation RPCs

begin;

-- The original ride_status enum was created before the in-progress lifecycle
-- state was introduced. Add the value idempotently before defining the new
-- lifecycle functions and policies. The immediate policy expressions below
-- compare status as text so this migration also works inside the same
-- transaction on PostgreSQL versions that defer use of a newly-added enum
-- label until commit.
do $$
begin
  if not exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'ride_status'
      and e.enumlabel = 'in_progress'
  ) then
    alter type public.ride_status add value 'in_progress';
  end if;
end
$$;

alter table public.rides
  add column if not exists planned_departure_time timestamptz,
  add column if not exists started_at timestamptz,
  add column if not exists completed_at timestamptz;

update public.rides
set planned_departure_time = departure_time
where planned_departure_time is null;

alter table public.ride_requests
  add column if not exists pickup_label text,
  add column if not exists pickup_lat double precision,
  add column if not exists pickup_lng double precision,
  add column if not exists scheduled_pickup_at timestamptz;

alter table public.organization_mobility_config
  add column if not exists ride_notification_config jsonb not null default
    '{"reminderMinutes":[15,5],"approachMeters":150,"arrivalMeters":50,"destinationMeters":250,"minAccuracyMeters":100,"staleSeconds":90,"consecutiveSamples":2}'::jsonb;

create table if not exists public.ride_pickup_points (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  request_id uuid not null unique references public.ride_requests (id) on delete cascade,
  rider_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  pickup_label text not null,
  pickup_lat double precision not null check (pickup_lat between -90 and 90),
  pickup_lng double precision not null check (pickup_lng between -180 and 180),
  scheduled_pickup_at timestamptz not null,
  pickup_status text not null default 'scheduled'
    check (pickup_status in ('scheduled','approaching','arrived','picked_up','skipped','cancelled')),
  consecutive_samples integer not null default 0 check (consecutive_samples >= 0),
  last_distance_m double precision,
  last_accuracy_m double precision,
  approached_at timestamptz,
  arrived_at timestamptz,
  picked_up_at timestamptz,
  confirmed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (ride_id, rider_id)
);

create index if not exists ride_pickup_points_ride_status_idx
  on public.ride_pickup_points (ride_id, pickup_status, scheduled_pickup_at);
create index if not exists ride_pickup_points_rider_idx
  on public.ride_pickup_points (rider_id, scheduled_pickup_at desc);

create trigger ride_pickup_points_set_updated_at
  before update on public.ride_pickup_points
  for each row execute function public.set_updated_at();

create table if not exists public.ride_live_locations (
  ride_id uuid primary key references public.rides (id) on delete cascade,
  driver_id uuid not null references public.profiles (id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m double precision not null check (accuracy_m >= 0 and accuracy_m <= 10000),
  speed_mps double precision check (speed_mps is null or (speed_mps >= 0 and speed_mps <= 150)),
  heading_deg double precision check (heading_deg is null or (heading_deg >= 0 and heading_deg < 360)),
  recorded_at timestamptz not null,
  received_at timestamptz not null default timezone('utc', now()),
  sequence_no bigint not null default 0 check (sequence_no >= 0),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists ride_live_locations_driver_idx
  on public.ride_live_locations (driver_id, updated_at desc);

create table if not exists public.ride_notification_events (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  pickup_point_id uuid references public.ride_pickup_points (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_type text not null,
  event_key text not null unique,
  created_at timestamptz not null default timezone('utc', now()),
  unique (ride_id, pickup_point_id, user_id, event_type)
);

create index if not exists ride_notification_events_ride_created_idx
  on public.ride_notification_events (ride_id, created_at desc);

comment on table public.ride_pickup_points is
  'Server-authoritative pickup schedule and per-rider pickup state. Coordinates are private to ride participants.';
comment on table public.ride_live_locations is
  'Short-lived latest authorized driver location. Historical samples are intentionally not retained here.';
comment on table public.ride_notification_events is
  'Idempotency ledger for ride lifecycle and pickup notifications.';

alter table public.ride_pickup_points enable row level security;
alter table public.ride_live_locations enable row level security;
alter table public.ride_notification_events enable row level security;

drop policy if exists ride_pickup_points_select_participant on public.ride_pickup_points;
create policy ride_pickup_points_select_participant
  on public.ride_pickup_points
  for select to authenticated
  using (
    exists (
      select 1
      from public.rides r
      where r.id = ride_id
        and r.status::text in ('active', 'in_progress', 'completed')
        and (
          r.driver_id = auth.uid()
          or exists (
            select 1 from public.ride_requests rr
            where rr.id = request_id and rr.rider_id = auth.uid() and rr.status = 'accepted'
          )
        )
    )
  );

drop policy if exists ride_live_locations_select_participant on public.ride_live_locations;
create policy ride_live_locations_select_participant
  on public.ride_live_locations
  for select to authenticated
  using (
    exists (
      select 1 from public.rides r
      where r.id = ride_id
        and r.status::text in ('active', 'in_progress')
        and (r.driver_id = auth.uid() or public.is_accepted_ride_rider(ride_id))
    )
  );

drop policy if exists ride_notification_events_select_own on public.ride_notification_events;
create policy ride_notification_events_select_own
  on public.ride_notification_events
  for select to authenticated
  using (user_id = auth.uid());

grant select on public.ride_pickup_points, public.ride_live_locations to authenticated;
grant select on public.ride_notification_events to authenticated;
grant all on public.ride_pickup_points, public.ride_live_locations, public.ride_notification_events to service_role;

do $$
begin
  begin
    alter publication supabase_realtime add table public.ride_live_locations;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.ride_pickup_points;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.rides;
  exception
    when duplicate_object or undefined_object then null;
  end;
end
$$;

-- Existing accepted requests are backfilled using the ride start as the safe
-- default pickup. Riders can replace it before the ride starts through the RPC.
insert into public.ride_pickup_points (
  ride_id, request_id, rider_id, organization_id, pickup_label,
  pickup_lat, pickup_lng, scheduled_pickup_at
)
select
  r.id,
  rr.id,
  rr.rider_id,
  r.organization_id,
  coalesce(nullif(rr.pickup_label, ''), r.start_label),
  coalesce(rr.pickup_lat, r.start_lat),
  coalesce(rr.pickup_lng, r.start_lng),
  coalesce(rr.scheduled_pickup_at, r.departure_time)
from public.ride_requests rr
join public.rides r on r.id = rr.ride_id
where rr.status = 'accepted'
on conflict (request_id) do nothing;

-- ---------------------------------------------------------------------------
-- Notification types and idempotent event funnel
-- ---------------------------------------------------------------------------

alter table public.app_notifications drop constraint if exists app_notifications_type_check;
alter table public.app_notifications add constraint app_notifications_type_check
  check (type in (
    'request_received', 'request_accepted', 'request_rejected', 'request_cancelled',
    'ride_cancelled', 'ride_reminder', 'pickup_reminder', 'pickup_final_reminder',
    'pickup_time_reached', 'driver_approaching', 'driver_arrived', 'ride_started',
    'destination_approaching', 'ride_completed', 'rating_reminder',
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
    when 'pickup_reminder' then 'ride_reminders'
    when 'pickup_final_reminder' then 'ride_reminders'
    when 'pickup_time_reached' then 'ride_reminders'
    when 'driver_approaching' then 'ride_reminders'
    when 'driver_arrived' then 'ride_reminders'
    when 'ride_started' then 'ride_reminders'
    when 'destination_approaching' then 'ride_reminders'
    when 'ride_completed' then 'ride_completions'
    when 'rating_reminder' then 'ratings'
    when 'achievement_earned' then 'achievements'
    when 'safe_arrival_pending' then 'ride_completions'
    when 'safe_arrival_confirmed' then 'ride_completions'
    else null
  end;
$$;

-- A separate event ledger makes notification delivery idempotent even when a
-- scheduler, API worker, or location update is retried concurrently.
create or replace function public.emit_ride_notification(
  p_ride_id uuid,
  p_pickup_point_id uuid,
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_event_key text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_ride_id is null or p_user_id is null or p_event_key is null then
    return false;
  end if;

  insert into public.ride_notification_events (
    ride_id, pickup_point_id, user_id, event_type, event_key
  ) values (
    p_ride_id, p_pickup_point_id, p_user_id, p_type, p_event_key
  ) on conflict (event_key) do nothing;

  if not found then
    return false;
  end if;

  perform public.notify_user(p_user_id, p_type, p_title, p_body, p_ride_id);
  return true;
end;
$$;

revoke all on function public.emit_ride_notification(uuid, uuid, uuid, text, text, text, text) from public;
grant execute on function public.emit_ride_notification(uuid, uuid, uuid, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Pickup point creation and durable reminder scheduling
-- ---------------------------------------------------------------------------

create or replace function public.schedule_pickup_notification_jobs(p_pickup_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pickup public.ride_pickup_points%rowtype;
  v_ride public.rides%rowtype;
  v_minutes integer;
  v_count integer := 0;
  v_reminders jsonb;
begin
  select * into v_pickup from public.ride_pickup_points where id = p_pickup_id;
  if v_pickup.id is null or v_pickup.pickup_status in ('picked_up', 'skipped', 'cancelled') then return 0; end if;

  select * into v_ride from public.rides where id = v_pickup.ride_id;
  if v_ride.id is null or v_ride.status in ('cancelled', 'completed') then return 0; end if;

  select coalesce(c.ride_notification_config -> 'reminderMinutes', '[15,5]'::jsonb)
    into v_reminders
  from public.organization_mobility_config c
  where c.organization_id = v_ride.organization_id;
  v_reminders := coalesce(v_reminders, '[15,5]'::jsonb);

  for v_minutes in
    select value::integer
    from jsonb_array_elements_text(v_reminders)
    where value ~ '^\d+$' and value::integer between 1 and 1440
  loop
    insert into public.background_jobs (
      job_type, organization_id, idempotency_key, available_at, payload
    ) values (
      'ride_pickup_notification',
      v_ride.organization_id,
      format('pickup:%s:reminder:%s:%s', v_pickup.id, v_minutes, extract(epoch from v_pickup.scheduled_pickup_at)::bigint),
      v_pickup.scheduled_pickup_at - make_interval(mins => v_minutes),
      jsonb_build_object(
        'rideId', v_pickup.ride_id,
        'pickupPointId', v_pickup.id,
        'userId', v_pickup.rider_id,
        'eventType', case
          when v_minutes = (
            select max(value::integer)
            from jsonb_array_elements_text(v_reminders)
            where value ~ '^\d+$'
          ) then 'pickup_reminder'
          else 'pickup_final_reminder'
        end,
        'scheduledAt', v_pickup.scheduled_pickup_at,
        'reminderMinutes', v_minutes
      )
    ) on conflict (idempotency_key) do nothing;
    if found then v_count := v_count + 1; end if;
  end loop;

  insert into public.background_jobs (
    job_type, organization_id, idempotency_key, available_at, payload
  ) values (
    'ride_pickup_notification',
    v_ride.organization_id,
    format('pickup:%s:scheduled:%s', v_pickup.id, extract(epoch from v_pickup.scheduled_pickup_at)::bigint),
    v_pickup.scheduled_pickup_at,
    jsonb_build_object(
      'rideId', v_pickup.ride_id,
      'pickupPointId', v_pickup.id,
      'userId', v_pickup.rider_id,
      'eventType', 'pickup_time_reached',
      'scheduledAt', v_pickup.scheduled_pickup_at
    )
  ) on conflict (idempotency_key) do nothing;
  if found then v_count := v_count + 1; end if;

  return v_count;
end;
$$;

create or replace function public.sync_ride_pickup_point()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides%rowtype;
begin
  select * into v_ride from public.rides where id = new.ride_id;
  if v_ride.id is null then return new; end if;

  if new.status = 'accepted' then
    insert into public.ride_pickup_points (
      ride_id, request_id, rider_id, organization_id, pickup_label,
      pickup_lat, pickup_lng, scheduled_pickup_at
    ) values (
      new.ride_id,
      new.id,
      new.rider_id,
      v_ride.organization_id,
      coalesce(nullif(new.pickup_label, ''), v_ride.start_label),
      coalesce(new.pickup_lat, v_ride.start_lat),
      coalesce(new.pickup_lng, v_ride.start_lng),
      coalesce(new.scheduled_pickup_at, v_ride.departure_time)
    ) on conflict (request_id) do update set
      pickup_label = excluded.pickup_label,
      pickup_lat = excluded.pickup_lat,
      pickup_lng = excluded.pickup_lng,
      scheduled_pickup_at = excluded.scheduled_pickup_at,
      updated_at = timezone('utc', now())
      where public.ride_pickup_points.pickup_status not in ('picked_up', 'cancelled');

    perform public.schedule_pickup_notification_jobs(
      (select id from public.ride_pickup_points where request_id = new.id)
    );
  elsif tg_op = 'UPDATE' and old.status = 'accepted' then
    update public.ride_pickup_points
    set pickup_status = case when pickup_status = 'picked_up' then pickup_status else 'cancelled' end,
        updated_at = timezone('utc', now())
    where request_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists ride_requests_sync_pickup_point on public.ride_requests;
create trigger ride_requests_sync_pickup_point
  after insert or update of status, pickup_label, pickup_lat, pickup_lng, scheduled_pickup_at
  on public.ride_requests
  for each row execute function public.sync_ride_pickup_point();

create or replace function public.schedule_pickup_notification_jobs_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.pickup_status in ('scheduled', 'approaching', 'arrived') then
    perform public.schedule_pickup_notification_jobs(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists ride_pickup_points_schedule_jobs on public.ride_pickup_points;
create trigger ride_pickup_points_schedule_jobs
  after insert or update of scheduled_pickup_at, pickup_status
  on public.ride_pickup_points
  for each row execute function public.schedule_pickup_notification_jobs_trigger();

-- ---------------------------------------------------------------------------
-- Durable job queue RPCs
-- ---------------------------------------------------------------------------

create or replace function public.claim_ride_notification_jobs(p_limit integer default 25)
returns table (
  id uuid,
  job_type text,
  attempts integer,
  payload jsonb
)
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Recover a worker lease after an API restart. The job remains durable and
  -- will be re-evaluated against the current ride/pickup state.
  update public.background_jobs
  set status = 'queued', locked_at = null
  where status = 'running'
    and locked_at < timezone('utc', now()) - interval '2 minutes';

  return query
  update public.background_jobs b
  set status = 'running', locked_at = timezone('utc', now()), attempts = b.attempts + 1
  where b.id in (
    select q.id
    from public.background_jobs q
    where q.job_type = 'ride_pickup_notification'
      and q.status = 'queued'
      and q.available_at <= timezone('utc', now())
    order by q.available_at asc, q.created_at asc
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 25), 100))
  )
  returning b.id, b.job_type, b.attempts, b.payload;
end;
$$;

create or replace function public.complete_ride_notification_job(p_job_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  update public.background_jobs
  set status = 'succeeded', completed_at = timezone('utc', now()), locked_at = null
  where id = p_job_id and status = 'running'
  returning true;
$$;

create or replace function public.retry_ride_notification_job(
  p_job_id uuid,
  p_error text,
  p_delay_seconds integer
)
returns boolean
language sql
security definer
set search_path = public
as $$
  update public.background_jobs
  set status = case when attempts >= 10 then 'failed' else 'queued' end,
      available_at = timezone('utc', now()) + make_interval(secs => greatest(1, p_delay_seconds)),
      last_error = left(coalesce(p_error, 'notification job failed'), 1000),
      locked_at = null
  where id = p_job_id and status = 'running'
  returning true;
$$;

create or replace function public.process_ride_notification_job(p_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.background_jobs%rowtype;
  v_ride public.rides%rowtype;
  v_pickup public.ride_pickup_points%rowtype;
  v_user_id uuid;
  v_event_type text;
  v_scheduled_at timestamptz;
  v_minutes integer;
  v_title text;
  v_body text;
begin
  select * into v_job from public.background_jobs where id = p_job_id and status = 'running' for update;
  if v_job.id is null then return false; end if;

  v_user_id := nullif(v_job.payload ->> 'userId', '')::uuid;
  v_event_type := v_job.payload ->> 'eventType';
  v_scheduled_at := nullif(v_job.payload ->> 'scheduledAt', '')::timestamptz;
  v_minutes := nullif(v_job.payload ->> 'reminderMinutes', '')::integer;

  select * into v_ride
  from public.rides
  where id = nullif(v_job.payload ->> 'rideId', '')::uuid;
  select * into v_pickup
  from public.ride_pickup_points
  where id = nullif(v_job.payload ->> 'pickupPointId', '')::uuid;

  if v_ride.id is null or v_pickup.id is null
     or v_ride.status in ('cancelled', 'completed')
     or v_pickup.pickup_status in ('picked_up', 'skipped', 'cancelled')
     or v_pickup.rider_id <> v_user_id
     or v_pickup.scheduled_pickup_at is distinct from v_scheduled_at
     or not exists (
       select 1 from public.ride_requests rr
       where rr.id = v_pickup.request_id and rr.status = 'accepted'
     ) then
    return false;
  end if;

  if v_event_type = 'pickup_reminder' then
    v_title := 'GreenCommute pickup reminder';
    v_body := format('Your GreenCommute pickup is in %s minutes.', coalesce(v_minutes, 15));
  elsif v_event_type = 'pickup_final_reminder' then
    v_title := 'GreenCommute pickup soon';
    v_body := format('Your GreenCommute pickup is in %s minutes. Please be ready.', coalesce(v_minutes, 5));
  elsif v_event_type = 'pickup_time_reached' then
    v_title := 'GreenCommute pickup time';
    v_body := 'Your scheduled GreenCommute pickup time has arrived.';
  else
    return false;
  end if;

  return public.emit_ride_notification(
    v_ride.id,
    v_pickup.id,
    v_user_id,
    v_event_type,
    v_title,
    v_body,
    format('job:%s', v_job.id)
  );
end;
$$;

revoke all on function public.claim_ride_notification_jobs(integer) from public;
revoke all on function public.complete_ride_notification_job(uuid) from public;
revoke all on function public.retry_ride_notification_job(uuid, text, integer) from public;
revoke all on function public.process_ride_notification_job(uuid) from public;
grant execute on function public.claim_ride_notification_jobs(integer) to service_role;
grant execute on function public.complete_ride_notification_job(uuid) to service_role;
grant execute on function public.retry_ride_notification_job(uuid, text, integer) to service_role;
grant execute on function public.process_ride_notification_job(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Server-authoritative live location and geofence processing
-- ---------------------------------------------------------------------------

create or replace function public.record_driver_location(
  p_ride_id uuid,
  p_driver_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_recorded_at timestamptz,
  p_accuracy_m double precision,
  p_speed_mps double precision default null,
  p_heading_deg double precision default null,
  p_sequence_no bigint default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides%rowtype;
  v_previous public.ride_live_locations%rowtype;
  v_point public.ride_pickup_points%rowtype;
  v_config jsonb := '{}'::jsonb;
  v_now timestamptz := timezone('utc', now());
  v_distance_m double precision;
  v_approach_m double precision;
  v_arrival_m double precision;
  v_destination_m double precision;
  v_min_accuracy_m double precision;
  v_stale_seconds integer;
  v_required_samples integer;
  v_qualified boolean;
  v_next_samples integer;
  v_user_id uuid;
  v_event_key text;
begin
  if p_ride_id is null or p_driver_id is null then
    raise exception 'Ride and driver are required' using errcode = '22023';
  end if;
  if p_latitude is null or p_latitude < -90 or p_latitude > 90
     or p_longitude is null or p_longitude < -180 or p_longitude > 180 then
    raise exception 'Location coordinates are invalid' using errcode = '22023';
  end if;
  if p_accuracy_m is null or p_accuracy_m < 0 or p_accuracy_m > 10000 then
    raise exception 'Location accuracy is invalid' using errcode = '22023';
  end if;
  if p_recorded_at is null then
    raise exception 'Location timestamp is required' using errcode = '22023';
  end if;

  select * into v_ride from public.rides where id = p_ride_id for update;
  if v_ride.id is null then
    raise exception 'Ride not found' using errcode = 'P0002';
  end if;
  if v_ride.driver_id <> p_driver_id then
    raise exception 'Only the assigned driver can publish ride location' using errcode = '42501';
  end if;
  if v_ride.status not in ('active', 'in_progress') then
    return jsonb_build_object('accepted', false, 'reason', 'ride_not_active');
  end if;
  if p_recorded_at < v_now - interval '5 minutes' or p_recorded_at > v_now + interval '30 seconds' then
    return jsonb_build_object('accepted', false, 'reason', 'stale_timestamp');
  end if;

  select * into v_previous from public.ride_live_locations where ride_id = p_ride_id;
  if v_previous.ride_id is not null and p_sequence_no <= v_previous.sequence_no then
    return jsonb_build_object(
      'accepted', false,
      'reason', 'out_of_order',
      'sequenceNo', v_previous.sequence_no,
      'recordedAt', v_previous.recorded_at
    );
  end if;

  if v_previous.ride_id is not null
     and extract(epoch from (p_recorded_at - v_previous.recorded_at)) between 0 and 10
     and public.distance_km(v_previous.latitude, v_previous.longitude, p_latitude, p_longitude) * 1000 > 5000 then
    return jsonb_build_object('accepted', false, 'reason', 'implausible_jump');
  end if;

  select coalesce(c.ride_notification_config, '{}'::jsonb)
    into v_config
  from public.organization_mobility_config c
  where c.organization_id = v_ride.organization_id;

  v_approach_m := greatest(50, least(1000, coalesce((v_config ->> 'approachMeters')::double precision, 150)));
  v_arrival_m := greatest(20, least(v_approach_m, coalesce((v_config ->> 'arrivalMeters')::double precision, 50)));
  v_destination_m := greatest(50, least(2000, coalesce((v_config ->> 'destinationMeters')::double precision, 250)));
  v_min_accuracy_m := greatest(10, least(500, coalesce((v_config ->> 'minAccuracyMeters')::double precision, 100)));
  v_stale_seconds := greatest(15, least(300, coalesce((v_config ->> 'staleSeconds')::integer, 90)));
  v_required_samples := greatest(1, least(5, coalesce((v_config ->> 'consecutiveSamples')::integer, 2)));

  insert into public.ride_live_locations (
    ride_id, driver_id, latitude, longitude, accuracy_m, speed_mps,
    heading_deg, recorded_at, received_at, sequence_no, updated_at
  ) values (
    p_ride_id, p_driver_id, p_latitude, p_longitude, p_accuracy_m, p_speed_mps,
    p_heading_deg, p_recorded_at, v_now, p_sequence_no, v_now
  ) on conflict (ride_id) do update set
    driver_id = excluded.driver_id,
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    accuracy_m = excluded.accuracy_m,
    speed_mps = excluded.speed_mps,
    heading_deg = excluded.heading_deg,
    recorded_at = excluded.recorded_at,
    received_at = excluded.received_at,
    sequence_no = excluded.sequence_no,
    updated_at = excluded.updated_at;

  v_qualified := p_accuracy_m <= v_min_accuracy_m
    and p_recorded_at >= v_now - make_interval(secs => v_stale_seconds);

  for v_point in
    select * from public.ride_pickup_points
    where ride_id = p_ride_id
      and pickup_status not in ('picked_up', 'skipped', 'cancelled')
    order by scheduled_pickup_at asc, created_at asc
    for update
  loop
    v_distance_m := public.distance_km(
      p_latitude, p_longitude, v_point.pickup_lat, v_point.pickup_lng
    ) * 1000;

    if not v_qualified then
      update public.ride_pickup_points
      set last_distance_m = v_distance_m,
          last_accuracy_m = p_accuracy_m
      where id = v_point.id;
      continue;
    end if;

    if v_distance_m <= v_approach_m then
      if v_point.pickup_status = 'scheduled' then
        update public.ride_pickup_points
        set pickup_status = 'approaching',
            approached_at = coalesce(approached_at, v_now),
            consecutive_samples = case when v_distance_m <= v_arrival_m then 1 else 0 end,
            last_distance_m = v_distance_m,
            last_accuracy_m = p_accuracy_m
        where id = v_point.id;

        perform public.emit_ride_notification(
          p_ride_id, v_point.id, v_point.rider_id, 'driver_approaching',
          'Your driver is approaching',
          'Your driver is approaching your pickup location.',
          format('pickup:%s:approaching', v_point.id)
        );
      elsif v_point.pickup_status = 'approaching' then
        v_next_samples := case when v_distance_m <= v_arrival_m
          then v_point.consecutive_samples + 1 else 0 end;
        update public.ride_pickup_points
        set consecutive_samples = v_next_samples,
            last_distance_m = v_distance_m,
            last_accuracy_m = p_accuracy_m
        where id = v_point.id;
      else
        v_next_samples := case when v_distance_m <= v_arrival_m
          then v_point.consecutive_samples + 1 else v_point.consecutive_samples end;
        update public.ride_pickup_points
        set consecutive_samples = v_next_samples,
            last_distance_m = v_distance_m,
            last_accuracy_m = p_accuracy_m
        where id = v_point.id;
      end if;

      select consecutive_samples into v_next_samples
      from public.ride_pickup_points where id = v_point.id;
      if v_distance_m <= v_arrival_m and v_next_samples >= v_required_samples
         and v_point.pickup_status <> 'arrived' then
        update public.ride_pickup_points
        set pickup_status = 'arrived', arrived_at = coalesce(arrived_at, v_now)
        where id = v_point.id and pickup_status <> 'picked_up';

        perform public.emit_ride_notification(
          p_ride_id, v_point.id, v_point.rider_id, 'driver_arrived',
          'Your driver has arrived',
          'Your driver has arrived at your pickup point. Confirm pickup in GreenCommute when you are together.',
          format('pickup:%s:arrived', v_point.id)
        );
      end if;
    elsif v_point.pickup_status = 'approaching'
      and v_distance_m > v_approach_m * 1.25 then
      update public.ride_pickup_points
      set pickup_status = 'scheduled', consecutive_samples = 0,
          last_distance_m = v_distance_m, last_accuracy_m = p_accuracy_m
      where id = v_point.id;
    end if;
  end loop;

  if v_ride.status = 'in_progress'
     and public.distance_km(p_latitude, p_longitude, v_ride.end_lat, v_ride.end_lng) * 1000 <= v_destination_m then
    for v_user_id in
      select v_ride.driver_id
      union
      select rr.rider_id from public.ride_requests rr
      where rr.ride_id = p_ride_id and rr.status = 'accepted'
    loop
      perform public.emit_ride_notification(
        p_ride_id, null, v_user_id, 'destination_approaching',
        'You are approaching your destination',
        'You are approaching your GreenCommute destination.',
        format('ride:%s:destination-approaching:%s', p_ride_id, v_user_id)
      );
    end loop;
  end if;

  return jsonb_build_object(
    'accepted', true,
    'rideId', p_ride_id,
    'sequenceNo', p_sequence_no,
    'recordedAt', p_recorded_at,
    'receivedAt', v_now,
    'location', jsonb_build_object(
      'latitude', p_latitude,
      'longitude', p_longitude,
      'accuracyM', p_accuracy_m,
      'speedMps', p_speed_mps,
      'headingDeg', p_heading_deg
    ),
    'pickups', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.scheduled_pickup_at)
      from public.ride_pickup_points p where p.ride_id = p_ride_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.record_driver_location(uuid, uuid, double precision, double precision, timestamptz, double precision, double precision, double precision, bigint) from public;
grant execute on function public.record_driver_location(uuid, uuid, double precision, double precision, timestamptz, double precision, double precision, double precision, bigint) to service_role;

-- ---------------------------------------------------------------------------
-- Pickup editing and confirmation
-- ---------------------------------------------------------------------------

create or replace function public.set_ride_request_pickup(
  p_request_id uuid,
  p_pickup_label text,
  p_pickup_lat double precision,
  p_pickup_lng double precision,
  p_scheduled_pickup_at timestamptz default null
)
returns public.ride_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_request public.ride_requests%rowtype;
  v_ride public.rides%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if p_pickup_lat is null or p_pickup_lat < -90 or p_pickup_lat > 90
     or p_pickup_lng is null or p_pickup_lng < -180 or p_pickup_lng > 180 then
    raise exception 'Pickup coordinates are invalid' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_pickup_label, '')), '') is null then
    raise exception 'Pickup label is required' using errcode = '22023';
  end if;

  select * into v_request from public.ride_requests where id = p_request_id for update;
  if v_request.id is null then raise exception 'Request not found' using errcode = 'P0002'; end if;
  if v_request.rider_id <> v_user then
    raise exception 'Only the rider can change this pickup' using errcode = '42501';
  end if;

  select * into v_ride from public.rides where id = v_request.ride_id for update;
  if v_ride.status <> 'active' then
    raise exception 'Pickup can only be changed before the ride starts' using errcode = 'check_violation';
  end if;
  if v_request.status not in ('pending', 'accepted') then
    raise exception 'Only an active request can have a pickup' using errcode = 'check_violation';
  end if;
  if p_scheduled_pickup_at is not null and p_scheduled_pickup_at < timezone('utc', now()) then
    raise exception 'Pickup time must be in the future' using errcode = 'check_violation';
  end if;

  update public.ride_requests
  set pickup_label = btrim(p_pickup_label),
      pickup_lat = p_pickup_lat,
      pickup_lng = p_pickup_lng,
      scheduled_pickup_at = coalesce(p_scheduled_pickup_at, v_request.scheduled_pickup_at, v_ride.departure_time)
  where id = p_request_id
  returning * into v_request;
  return v_request;
end;
$$;

create or replace function public.confirm_ride_pickup(p_pickup_point_id uuid)
returns public.ride_pickup_points
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_point public.ride_pickup_points%rowtype;
  v_ride public.rides%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select * into v_point from public.ride_pickup_points where id = p_pickup_point_id for update;
  if v_point.id is null then raise exception 'Pickup point not found' using errcode = 'P0002'; end if;
  select * into v_ride from public.rides where id = v_point.ride_id;
  if v_ride.driver_id <> v_user and not exists (
    select 1 from public.ride_requests rr
    where rr.id = v_point.request_id and rr.rider_id = v_user and rr.status = 'accepted'
  ) then
    raise exception 'Only this ride''s driver or rider can confirm pickup' using errcode = '42501';
  end if;
  if v_ride.status not in ('active', 'in_progress') then
    raise exception 'Pickup can no longer be confirmed' using errcode = 'check_violation';
  end if;
  if v_point.pickup_status in ('cancelled', 'skipped') then
    raise exception 'This pickup is no longer active' using errcode = 'check_violation';
  end if;

  update public.ride_pickup_points
  set pickup_status = 'picked_up',
      picked_up_at = coalesce(picked_up_at, timezone('utc', now())),
      confirmed_by = v_user,
      updated_at = timezone('utc', now())
  where id = p_pickup_point_id
  returning * into v_point;
  return v_point;
end;
$$;

revoke all on function public.set_ride_request_pickup(uuid, text, double precision, double precision, timestamptz) from public;
revoke all on function public.confirm_ride_pickup(uuid) from public;
grant execute on function public.set_ride_request_pickup(uuid, text, double precision, double precision, timestamptz) to authenticated;
grant execute on function public.confirm_ride_pickup(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Lifecycle notifications and latest-location cleanup
-- ---------------------------------------------------------------------------

create or replace function public.notify_ride_started()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  if new.status = 'in_progress' and old.status is distinct from new.status then
    update public.rides
    set started_at = coalesce(started_at, timezone('utc', now()))
    where id = new.id;

    for v_user in
      select new.driver_id
      union
      select rr.rider_id from public.ride_requests rr
      where rr.ride_id = new.id and rr.status = 'accepted'
    loop
      perform public.emit_ride_notification(
        new.id, null, v_user, 'ride_started',
        'Your GreenCommute ride has started',
        'Your GreenCommute ride has started. Live navigation is available.',
        format('ride:%s:started:%s', new.id, v_user)
      );
    end loop;
  elsif new.status = 'completed' and old.status is distinct from new.status then
    update public.rides
    set completed_at = coalesce(completed_at, timezone('utc', now()))
    where id = new.id;
    delete from public.ride_live_locations where ride_id = new.id;
  elsif new.status = 'cancelled' and old.status is distinct from new.status then
    delete from public.ride_live_locations where ride_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists rides_notify_started_and_cleanup on public.rides;
create trigger rides_notify_started_and_cleanup
  after update of status on public.rides
  for each row execute function public.notify_ride_started();

-- Keep the current ride's schedule in sync when a driver edits departure time.
create or replace function public.sync_pickup_schedule_from_ride()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.departure_time is distinct from old.departure_time and new.status = 'active' then
    update public.ride_pickup_points
    set scheduled_pickup_at = coalesce(
      case when scheduled_pickup_at = old.departure_time then new.departure_time else scheduled_pickup_at end,
      new.departure_time
    )
    where ride_id = new.id and pickup_status not in ('picked_up', 'cancelled', 'skipped');
  end if;
  return new;
end;
$$;

drop trigger if exists rides_sync_pickup_schedule on public.rides;
create trigger rides_sync_pickup_schedule
  after update of departure_time on public.rides
  for each row execute function public.sync_pickup_schedule_from_ride();

grant select on public.ride_pickup_points, public.ride_live_locations to authenticated;

notify pgrst, 'reload schema';

commit;
