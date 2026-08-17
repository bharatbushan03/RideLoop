-- My Rides: cancellation rules, contact sharing policy, and the
-- request_cancelled notification event.
--
-- Cancellation rules:
--   * cancel_ride_request(p_request_id): a RIDER may cancel their own pending
--     OR accepted request while the ride is active. Cancelling an accepted
--     request restores the seat (via the existing seat-sync trigger, under a
--     ride row lock) and notifies the driver (request_cancelled).
--   * cancel_ride(p_ride_id): a DRIVER may cancel their active ride. The
--     existing rides_notify_status_change trigger voids every pending/accepted
--     request and notifies those riders (ride_cancelled).
--   * A request can never be cancelled after the ride left the active state.
--
-- Contact sharing (pilot safety policy):
--   * Phone/email are NEVER part of list queries or summaries.
--   * reveal_ride_contact() is the ONLY path to a counterpart's contact
--     details, and it returns a row only when there is an ACCEPTED request
--     between the caller and the other participant on that ride:
--       - driver + p_rider_id  → that rider's contact (accepted only)
--       - rider (no p_rider_id) → the driver's contact (accepted only)
--     Anything else returns zero rows. Nothing is persisted client-side.

-- ---------------------------------------------------------------------------
-- 1. New event: request_cancelled (rider cancels → driver is notified)
-- ---------------------------------------------------------------------------
alter table public.app_notifications drop constraint app_notifications_type_check;

alter table public.app_notifications add constraint app_notifications_type_check
  check (type in (
    'request_received',
    'request_accepted',
    'request_rejected',
    'request_cancelled',
    'ride_cancelled',
    'ride_reminder',
    'ride_completed',
    'rating_reminder'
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
    else null
  end;
$$;

-- ---------------------------------------------------------------------------
-- 2. cancel_ride_request — rider cancels their own pending/accepted request
-- ---------------------------------------------------------------------------
create or replace function public.cancel_ride_request(p_request_id uuid)
returns public.ride_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_request public.ride_requests%rowtype;
  v_ride public.rides%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  -- Row lock: serializes with a concurrent accept/reject from the driver.
  select * into v_request
  from public.ride_requests
  where id = p_request_id
  for update;

  if v_request.id is null then
    raise exception 'Request not found' using errcode = 'foreign_key_violation';
  end if;

  if v_request.rider_id <> v_user_id then
    raise exception 'Only the rider can cancel their own request'
      using errcode = 'check_violation';
  end if;

  if v_request.status not in ('pending', 'accepted') then
    raise exception 'This request has already been resolved'
      using errcode = 'check_violation';
  end if;

  select * into v_ride
  from public.rides
  where id = v_request.ride_id
  for update;

  if v_ride.id is null or v_ride.status is distinct from 'active' then
    raise exception 'Requests can only be cancelled while the ride is active'
      using errcode = 'check_violation';
  end if;

  -- The seat-sync trigger restores the seat when an accepted request is
  -- cancelled (under the ride lock held above).
  update public.ride_requests
  set status = 'cancelled'
  where id = p_request_id
  returning * into v_request;

  perform public.notify_user(
    v_ride.driver_id,
    'request_cancelled',
    'Seat request cancelled',
    'A rider cancelled their seat request on your ride.',
    v_ride.id
  );

  return v_request;
end;
$$;

comment on function public.cancel_ride_request(uuid) is
  'Rider cancels their own pending or accepted request while the ride is '
  'active. Cancelling an accepted request restores the seat and notifies the '
  'driver (request_cancelled).';

-- ---------------------------------------------------------------------------
-- 3. cancel_ride — driver cancels their active ride
-- ---------------------------------------------------------------------------
create or replace function public.cancel_ride(p_ride_id uuid)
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
    raise exception 'Only the driver can cancel this ride'
      using errcode = 'check_violation';
  end if;

  if v_ride.status is distinct from 'active' then
    raise exception 'Only active rides can be cancelled'
      using errcode = 'check_violation';
  end if;

  -- Fires rides_notify_status_change: voids pending/accepted requests and
  -- notifies those riders (ride_cancelled).
  update public.rides
  set status = 'cancelled'
  where id = p_ride_id
  returning * into v_ride;

  return v_ride;
end;
$$;

comment on function public.cancel_ride(uuid) is
  'Driver cancels their active ride. Voids all pending/accepted requests and '
  'notifies affected riders (ride_cancelled).';

-- ---------------------------------------------------------------------------
-- 4. reveal_ride_contact — accepted-participant contact sharing (pilot policy)
-- ---------------------------------------------------------------------------
create or replace function public.reveal_ride_contact(
  p_ride_id uuid,
  p_rider_id uuid default null
)
returns table (full_name text, phone text, email text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_ride public.rides%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  select * into v_ride
  from public.rides
  where id = p_ride_id;

  if v_ride.id is null then
    raise exception 'Ride not found' using errcode = 'foreign_key_violation';
  end if;

  if v_ride.driver_id = v_user_id then
    -- Driver asking for a passenger: only when that rider has an ACCEPTED
    -- request on this ride. Unknown rider ids return zero rows.
    return query
      select p.full_name, p.phone, p.email
      from public.profiles p
      where p.id = p_rider_id
        and exists (
          select 1 from public.ride_requests rr
          where rr.ride_id = p_ride_id
            and rr.rider_id = p_rider_id
            and rr.status = 'accepted'
        );
  end if;

  -- Rider asking for the driver: only after their own request is accepted.
  return query
    select p.full_name, p.phone, p.email
    from public.profiles p
    where p.id = v_ride.driver_id
      and exists (
        select 1 from public.ride_requests rr
        where rr.ride_id = p_ride_id
          and rr.rider_id = v_user_id
          and rr.status = 'accepted'
      );
end;
$$;

comment on function public.reveal_ride_contact(uuid, uuid) is
  'Pilot safety policy: returns the counterpart''s phone/email only between '
  'participants of an ACCEPTED ride (driver → accepted passenger via '
  'p_rider_id; rider → driver). Zero rows otherwise. Never used in lists — '
  'always an explicit, user-triggered call.';

-- ---------------------------------------------------------------------------
-- 5. Grants
-- ---------------------------------------------------------------------------
revoke all on function public.cancel_ride_request(uuid) from public;
grant execute on function public.cancel_ride_request(uuid) to authenticated;

revoke all on function public.cancel_ride(uuid) from public;
grant execute on function public.cancel_ride(uuid) to authenticated;

revoke all on function public.reveal_ride_contact(uuid, uuid) from public;
grant execute on function public.reveal_ride_contact(uuid, uuid) to authenticated;