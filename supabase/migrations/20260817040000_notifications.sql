-- GreenCommute notifications: preferences, device push tokens, and a server-side
-- push queue drained by the `send-pushes` edge function (Expo Push today,
-- FCM later — the edge function is the only piece that speaks to a push
-- vendor).
--
-- Event types (app_notifications.type):
--   request_received    ride requests      — driver is notified
--   request_accepted    request_updates    — rider is notified
--   request_rejected    request_updates    — rider is notified
--   ride_cancelled      ride_cancellations — riders with pending/accepted requests
--   ride_reminder       ride_reminders     — driver + accepted riders, 24h window
--   ride_completed      ride_completions   — accepted riders
--   rating_reminder     ratings            — driver + accepted riders after completion
--
-- Rules:
--   * Every event flows through notify_user() which checks the recipient's
--     notification preferences FIRST — a disabled preference suppresses both
--     the in-app row and the push queue entry.
--   * Push payloads (push_queue.title/body/data) never contain route labels,
--     contact details, or personal names — "Your GreenCommute ride request was
--     accepted.", not "Riley accepted a seat on your Mission District →
--     Palo Alto ride.".
--   * Push tokens live in push_tokens with no client grants — registration and
--     unregistration happen exclusively through the security-definer RPCs.
--   * push_queue is invisible to clients entirely; only the edge function
--     (service role) reads and drains it.
--   * notify_user() itself is NOT exposed to clients (revoked from public).

-- ---------------------------------------------------------------------------
-- Notification preferences
-- ---------------------------------------------------------------------------
create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  ride_requests boolean not null default true,
  request_updates boolean not null default true,
  ride_cancellations boolean not null default true,
  ride_reminders boolean not null default true,
  ride_completions boolean not null default true,
  ratings boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.notification_preferences is
  'Per-user notification toggles. A disabled preference suppresses the whole '
  'event (in-app row and push). Preferences never store contact or route data.';

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row
  execute function public.set_updated_at();

alter table public.notification_preferences enable row level security;

create policy notification_preferences_select_own
  on public.notification_preferences
  for select
  to authenticated
  using (user_id = auth.uid());

create policy notification_preferences_update_own
  on public.notification_preferences
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, update on public.notification_preferences to authenticated;
grant all on public.notification_preferences to service_role;

-- ---------------------------------------------------------------------------
-- Device push tokens (RPC-managed only)
-- ---------------------------------------------------------------------------
create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique,
  platform text not null
    constraint push_tokens_platform_check check (platform in ('ios', 'android')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  revoked_at timestamptz
);

comment on table public.push_tokens is
  'Device push tokens. Written only via register_push_token/unregister_push_token; '
  'clients have no direct table access. Token strings are the only data here.';

create index push_tokens_user_active_idx
  on public.push_tokens (user_id)
  where revoked_at is null;

alter table public.push_tokens enable row level security;

create policy push_tokens_select_own
  on public.push_tokens
  for select
  to authenticated
  using (user_id = auth.uid());

create policy push_tokens_update_own
  on public.push_tokens
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy push_tokens_delete_own
  on public.push_tokens
  for delete
  to authenticated
  using (user_id = auth.uid());

grant select, update, delete on public.push_tokens to authenticated;
grant all on public.push_tokens to service_role;

-- ---------------------------------------------------------------------------
-- Outbound push queue (service role / edge function only)
-- ---------------------------------------------------------------------------
create table public.push_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null,
  platform text not null
    constraint push_queue_platform_check check (platform in ('ios', 'android')),
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  sent_at timestamptz,
  attempts integer not null default 0,
  last_error text
);

comment on table public.push_queue is
  'Push messages awaiting delivery. Drained by the send-pushes edge function '
  '(service role). data holds only {type, rideId} — never route or contact info.';

create index push_queue_undelivered_idx
  on public.push_queue (created_at)
  where sent_at is null;

alter table public.push_queue enable row level security;
grant all on public.push_queue to service_role;

-- ---------------------------------------------------------------------------
-- Event type → preference key
-- ---------------------------------------------------------------------------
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
    when 'ride_cancelled' then 'ride_cancellations'
    when 'ride_reminder' then 'ride_reminders'
    when 'ride_completed' then 'ride_completions'
    when 'rating_reminder' then 'ratings'
    else null
  end;
$$;

-- ---------------------------------------------------------------------------
-- notify_user: single funnel for every notification event.
--   * ensures a preferences row exists (defaults: all on)
--   * gates the event on the recipient's preference
--   * writes the in-app notification
--   * enqueues a push message per active device token
-- Payload copy is deliberately generic — no names, routes, or contacts.
-- ---------------------------------------------------------------------------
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
  v_ride_requests boolean;
  v_request_updates boolean;
  v_ride_cancellations boolean;
  v_ride_reminders boolean;
  v_ride_completions boolean;
  v_ratings boolean;
begin
  if p_user_id is null then
    return;
  end if;

  insert into public.notification_preferences (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  if v_pref is not null then
    select
      ride_requests, request_updates, ride_cancellations,
      ride_reminders, ride_completions, ratings
    into
      v_ride_requests, v_request_updates, v_ride_cancellations,
      v_ride_reminders, v_ride_completions, v_ratings
    from public.notification_preferences
    where user_id = p_user_id;

    if (
      (v_pref = 'ride_requests' and not v_ride_requests) or
      (v_pref = 'request_updates' and not v_request_updates) or
      (v_pref = 'ride_cancellations' and not v_ride_cancellations) or
      (v_pref = 'ride_reminders' and not v_ride_reminders) or
      (v_pref = 'ride_completions' and not v_ride_completions) or
      (v_pref = 'ratings' and not v_ratings)
    ) then
      return;
    end if;
  end if;

  begin
    insert into public.app_notifications (user_id, type, title, body, ride_id)
    values (p_user_id, p_type, p_title, p_body, p_ride_id);
  -- Reminders are once-per-ride-per-user: a concurrent cron/app run that won
  -- the race already recorded it, so this is not an error — just skip it.
  exception when unique_violation then
    if p_type in ('ride_reminder', 'rating_reminder') then
      return;
    end if;
    raise;
  end;

  insert into public.push_queue (user_id, token, platform, title, body, data)
  select
    p_user_id,
    t.token,
    t.platform,
    p_title,
    p_body,
    jsonb_build_object(
      'type', p_type,
      'rideId', p_ride_id
    )
  from public.push_tokens t
  where t.user_id = p_user_id
    and t.revoked_at is null;
end;
$$;

comment on function public.notify_user(uuid, text, text, text, uuid) is
  'Internal: records an in-app notification and enqueues a push message for a '
  'user, honoring their notification preferences. Not exposed to clients.';

revoke all on function public.notify_user(uuid, text, text, text, uuid) from public;
revoke all on function public.notification_pref_for_type(text) from public;
grant execute on function public.notify_user(uuid, text, text, text, uuid) to service_role;
grant execute on function public.notification_pref_for_type(text) to service_role;

-- ---------------------------------------------------------------------------
-- Widen app_notifications.type to all seven events
-- ---------------------------------------------------------------------------
alter table public.app_notifications drop constraint app_notifications_type_check;

alter table public.app_notifications add constraint app_notifications_type_check
  check (type in (
    'request_received',
    'request_accepted',
    'request_rejected',
    'ride_cancelled',
    'ride_reminder',
    'ride_completed',
    'rating_reminder'
  ));

-- Reminder events are once per ride per user — the per-type partial unique
-- indexes are the final guard against duplicate reminders from overlapping
-- cron runs. (Separate indexes per type so a ride_reminder before departure
-- does not block the rating_reminder after completion.)
create unique index app_notifications_ride_reminder_unique
  on public.app_notifications (user_id, ride_id)
  where type = 'ride_reminder';

create unique index app_notifications_rating_reminder_unique
  on public.app_notifications (user_id, ride_id)
  where type = 'rating_reminder';

-- ---------------------------------------------------------------------------
-- Re-route request flow notifications through notify_user (generic copy)
-- ---------------------------------------------------------------------------
create or replace function public.request_ride(p_ride_id uuid)
returns public.ride_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rider_id uuid := auth.uid();
  v_ride public.rides%rowtype;
  v_request public.ride_requests%rowtype;
begin
  if v_rider_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_rider_id and p.account_status = 'active'
  ) then
    raise exception 'Only active pilot accounts can request rides'
      using errcode = 'check_violation';
  end if;

  -- Row lock: serializes concurrent requests on the same ride.
  select * into v_ride
  from public.rides
  where id = p_ride_id
  for update;

  if v_ride.id is null then
    raise exception 'Ride not found' using errcode = 'foreign_key_violation';
  end if;

  if v_ride.status is distinct from 'active' then
    raise exception 'Requests can only be created for active rides'
      using errcode = 'check_violation';
  end if;

  if v_ride.driver_id = v_rider_id then
    raise exception 'Drivers cannot request a seat on their own ride'
      using errcode = 'check_violation';
  end if;

  if v_ride.seats_available < 1 then
    raise exception 'No seats available on this ride'
      using errcode = 'check_violation';
  end if;

  -- The unique partial index (ride_id, rider_id) where status in
  -- ('pending','accepted') rejects concurrent duplicates with unique_violation.
  begin
    insert into public.ride_requests (ride_id, rider_id, status)
    values (p_ride_id, v_rider_id, 'pending')
    returning * into v_request;
  exception when unique_violation then
    raise exception 'You already have an active request for this ride'
      using errcode = 'check_violation';
  end;

  perform public.notify_user(
    v_ride.driver_id,
    'request_received',
    'New seat request',
    'A rider requested a seat on your ride.',
    p_ride_id
  );

  return v_request;
end;
$$;

create or replace function public.respond_ride_request(
  p_request_id uuid,
  p_decision text
)
returns public.ride_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver_id uuid := auth.uid();
  v_request public.ride_requests%rowtype;
  v_ride public.rides%rowtype;
  v_decision public.ride_request_status;
begin
  if v_driver_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_decision not in ('accepted', 'rejected') then
    raise exception 'Decision must be accepted or rejected'
      using errcode = 'check_violation';
  end if;

  -- Row lock on the request: two responses to the same request serialize;
  -- the second sees status <> 'pending' and fails.
  select * into v_request
  from public.ride_requests
  where id = p_request_id
  for update;

  if v_request.id is null then
    raise exception 'Request not found' using errcode = 'foreign_key_violation';
  end if;

  select * into v_ride
  from public.rides
  where id = v_request.ride_id
  for update;

  if v_ride.driver_id <> v_driver_id then
    raise exception 'Only the driver can respond to this request'
      using errcode = 'check_violation';
  end if;

  if v_request.status is distinct from 'pending' then
    raise exception 'This request has already been handled'
      using errcode = 'check_violation';
  end if;

  v_decision := p_decision::public.ride_request_status;

  -- The seat-sync trigger (ride_requests_sync_seats) consumes a seat on
  -- acceptance under the ride row lock held above and raises when the ride is
  -- full — two riders can never consume the final seat simultaneously.
  update public.ride_requests
  set status = v_decision
  where id = p_request_id
  returning * into v_request;

  if v_decision = 'accepted' then
    perform public.notify_user(
      v_request.rider_id,
      'request_accepted',
      'Seat request accepted',
      'Your GreenCommute ride request was accepted.',
      v_ride.id
    );
  else
    perform public.notify_user(
      v_request.rider_id,
      'request_rejected',
      'Seat request declined',
      'Your GreenCommute ride request was declined.',
      v_ride.id
    );
  end if;

  return v_request;
end;
$$;

-- ---------------------------------------------------------------------------
-- Ride status-change notifications (cancelled / completed)
-- ---------------------------------------------------------------------------
create or replace function public.rides_notify_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  if new.status = 'cancelled' then
    -- Tell riders with pending or accepted requests that the ride is gone.
    for v_request in
      select rider_id
      from public.ride_requests
      where ride_id = new.id
        and status in ('pending', 'accepted')
    loop
      perform public.notify_user(
        v_request.rider_id,
        'ride_cancelled',
        'Ride cancelled',
        'Your GreenCommute ride was cancelled.',
        new.id
      );
    end loop;

    -- Void the outstanding requests (restores seats via the seat-sync trigger).
    update public.ride_requests
    set status = 'cancelled'
    where ride_id = new.id
      and status in ('pending', 'accepted');
  end if;

  if new.status = 'completed' then
    for v_request in
      select rider_id
      from public.ride_requests
      where ride_id = new.id
        and status = 'accepted'
    loop
      perform public.notify_user(
        v_request.rider_id,
        'ride_completed',
        'Ride completed',
        'Your GreenCommute ride is complete.',
        new.id
      );
      perform public.notify_user(
        v_request.rider_id,
        'rating_reminder',
        'Rate your ride',
        'Rate your GreenCommute ride from the My Rides tab.',
        new.id
      );
    end loop;

    perform public.notify_user(
      new.driver_id,
      'rating_reminder',
      'Rate your ride',
      'Rate your GreenCommute riders from the My Rides tab.',
      new.id
    );
  end if;

  return new;
end;
$$;

create trigger rides_notify_status_change
  after update of status on public.rides
  for each row
  execute function public.rides_notify_status_change();

-- ---------------------------------------------------------------------------
-- Driver RPC: mark a ride completed (fires the status-change trigger)
-- ---------------------------------------------------------------------------
create or replace function public.complete_ride(p_ride_id uuid)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver_id uuid := auth.uid();
  v_ride public.rides%rowtype;
begin
  if v_driver_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  select * into v_ride
  from public.rides
  where id = p_ride_id
  for update;

  if v_ride.id is null then
    raise exception 'Ride not found' using errcode = 'foreign_key_violation';
  end if;

  if v_ride.driver_id <> v_driver_id then
    raise exception 'Only the driver can complete this ride'
      using errcode = 'check_violation';
  end if;

  if v_ride.status is distinct from 'in_progress' then
    raise exception 'Only in-progress rides can be completed'
      using errcode = 'check_violation';
  end if;

  update public.rides
  set status = 'completed'
  where id = p_ride_id
  returning * into v_ride;

  return v_ride;
end;
$$;

comment on function public.complete_ride(uuid) is
  'Driver marks an in-progress ride completed. Fires rides_notify_status_change, '
  'which notifies accepted riders (ride_completed + rating_reminder) and the '
  'driver (rating_reminder).';

create or replace function public.start_ride(p_ride_id uuid)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver_id uuid := auth.uid();
  v_ride public.rides%rowtype;
begin
  if v_driver_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  select * into v_ride
  from public.rides
  where id = p_ride_id
  for update;

  if v_ride.id is null then
    raise exception 'Ride not found' using errcode = 'foreign_key_violation';
  end if;

  if v_ride.driver_id <> v_driver_id then
    raise exception 'Only the driver can start this ride'
      using errcode = 'check_violation';
  end if;

  if v_ride.status is distinct from 'active' then
    raise exception 'Only active rides can be started'
      using errcode = 'check_violation';
  end if;

  update public.rides
  set status = 'in_progress'
  where id = p_ride_id
  returning * into v_ride;

  return v_ride;
end;
$$;

comment on function public.start_ride(uuid) is
  'Driver marks an active ride as in-progress (trip has begun).';

-- ---------------------------------------------------------------------------
-- Upcoming-ride reminders (24h window, once per ride per user)
-- ---------------------------------------------------------------------------
create or replace function public.notify_upcoming_ride_reminders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_participant record;
  v_sent integer := 0;
begin
  -- Serialize overlapping runs (cron + app foreground check).
  perform pg_advisory_xact_lock(hashtext('greencommute_ride_reminders'));

  for v_participant in
    with participants as (
      select r.driver_id as user_id, r.id as ride_id
      from public.rides r
      where r.status = 'active'
        and r.departure_time > timezone('utc', now())
        and r.departure_time <= timezone('utc', now()) + interval '24 hours'
      union
      select rr.rider_id as user_id, rr.ride_id as ride_id
      from public.ride_requests rr
      join public.rides r on r.id = rr.ride_id
      where rr.status = 'accepted'
        and r.status = 'active'
        and r.departure_time > timezone('utc', now())
        and r.departure_time <= timezone('utc', now()) + interval '24 hours'
    )
    select distinct user_id, ride_id
    from participants
  loop
    -- The partial unique index app_notifications_reminder_unique is the final
    -- guard against races even without the advisory lock.
    if not exists (
      select 1 from public.app_notifications n
      where n.user_id = v_participant.user_id
        and n.ride_id = v_participant.ride_id
        and n.type = 'ride_reminder'
    ) then
      perform public.notify_user(
        v_participant.user_id,
        'ride_reminder',
        'Ride reminder',
        'Your GreenCommute ride departs soon.',
        v_participant.ride_id
      );
      v_sent := v_sent + 1;
    end if;
  end loop;

  return v_sent;
end;
$$;

comment on function public.notify_upcoming_ride_reminders() is
  'Creates ride_reminder notifications (in-app + push) for the driver and '
  'accepted riders of active rides departing within 24 hours. Idempotent — at '
  'most one reminder per ride per user. Returns the number of new reminders. '
  'Schedule it hourly with pg_cron once enabled: '
  'select cron.schedule(''ride-reminders'', ''0 * * * *'', '
  '$$select public.notify_upcoming_ride_reminders();$$);';

-- ---------------------------------------------------------------------------
-- Preference + token RPCs
-- ---------------------------------------------------------------------------
create or replace function public.set_notification_preferences(
  p_ride_requests boolean default true,
  p_request_updates boolean default true,
  p_ride_cancellations boolean default true,
  p_ride_reminders boolean default true,
  p_ride_completions boolean default true,
  p_ratings boolean default true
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
    ride_reminders, ride_completions, ratings
  )
  values (
    v_user_id, p_ride_requests, p_request_updates, p_ride_cancellations,
    p_ride_reminders, p_ride_completions, p_ratings
  )
  on conflict (user_id) do update set
    ride_requests = excluded.ride_requests,
    request_updates = excluded.request_updates,
    ride_cancellations = excluded.ride_cancellations,
    ride_reminders = excluded.ride_reminders,
    ride_completions = excluded.ride_completions,
    ratings = excluded.ratings,
    updated_at = timezone('utc', now())
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.set_notification_preferences(boolean, boolean, boolean, boolean, boolean, boolean) is
  'Upserts the caller''s notification preferences. Missing arguments default to true.';

create or replace function public.register_push_token(
  p_token text,
  p_platform text
)
returns public.push_tokens
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_row public.push_tokens%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_token is null or length(trim(p_token)) = 0 then
    raise exception 'A device token is required' using errcode = 'check_violation';
  end if;

  if p_platform not in ('ios', 'android') then
    raise exception 'Platform must be ios or android' using errcode = 'check_violation';
  end if;

  insert into public.push_tokens (user_id, token, platform)
  values (v_user_id, trim(p_token), p_platform)
  on conflict (token) do update set
    user_id = excluded.user_id,
    platform = excluded.platform,
    revoked_at = null,
    updated_at = timezone('utc', now())
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.register_push_token(text, text) is
  'Registers the caller''s device push token (upsert by token). Re-registering '
  're-activates a previously revoked token.';

create or replace function public.unregister_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_token is null or length(trim(p_token)) = 0 then
    raise exception 'A device token is required' using errcode = 'check_violation';
  end if;

  update public.push_tokens
  set revoked_at = timezone('utc', now())
  where user_id = auth.uid()
    and token = trim(p_token);
end;
$$;

comment on function public.unregister_push_token(text) is
  'Soft-revokes the caller''s device token so no further pushes are queued.';

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.complete_ride(uuid) from public;
grant execute on function public.complete_ride(uuid) to authenticated;

revoke all on function public.notify_upcoming_ride_reminders() from public;
grant execute on function public.notify_upcoming_ride_reminders() to authenticated;

revoke all on function public.set_notification_preferences(boolean, boolean, boolean, boolean, boolean, boolean) from public;
grant execute on function public.set_notification_preferences(boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;

revoke all on function public.register_push_token(text, text) from public;
grant execute on function public.register_push_token(text, text) to authenticated;

revoke all on function public.unregister_push_token(text) from public;
grant execute on function public.unregister_push_token(text) to authenticated;

-- request_ride / respond_ride_request were recreated above — re-apply grants.
revoke all on function public.request_ride(uuid) from public;
grant execute on function public.request_ride(uuid) to authenticated;
revoke all on function public.respond_ride_request(uuid, text) from public;
grant execute on function public.respond_ride_request(uuid, text) to authenticated;
