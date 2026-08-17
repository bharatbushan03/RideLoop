-- Ride seat request flow (atomic, server-side).
--
-- request_ride(): creates a pending request with every business rule enforced
--   inside one transaction, with a row lock on the ride:
--   * caller authenticated
--   * rider account active
--   * ride exists and is active
--   * rider is not the driver
--   * seats are available
--   * no duplicate active (pending/accepted) request for the same ride
--   (unique partial index is the final guard against concurrent duplicates)
-- respond_ride_request(): driver accept/reject with atomic seat reservation:
--   * request exists and is still pending (row lock serializes double responses)
--   * caller is the driver of the ride
--   * accept consumes a seat via the existing seat-sync trigger, which takes a
--     row lock on the ride and fails when no seats remain (race-safe: two
--     concurrent accepts of the final seat cannot both succeed)
-- Both RPCs record an app_notifications row so participants are notified
-- in-app. Contact details are never written to notifications or returned.
--
-- Request creation does NOT consume a seat (pending = intent). Seats are
-- consumed atomically on accept.

create table public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null
    constraint app_notifications_type_check
    check (type in ('request_received', 'request_accepted', 'request_rejected')),
  title text not null,
  body text not null,
  ride_id uuid references public.rides (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

comment on table public.app_notifications is
  'In-app notifications. Contact details are never stored here.';

create index app_notifications_user_created_idx
  on public.app_notifications (user_id, created_at desc);

alter table public.app_notifications enable row level security;

create policy notifications_select_own
  on public.app_notifications
  for select
  to authenticated
  using (user_id = auth.uid());

create policy notifications_update_own
  on public.app_notifications
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, update on public.app_notifications to authenticated;
grant all on public.app_notifications to service_role;

-- ---------------------------------------------------------------------------
-- request_ride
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
  v_rider_name text;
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

  select coalesce(p.full_name, 'A rider') into v_rider_name
  from public.profiles p
  where p.id = v_rider_id;

  insert into public.app_notifications (user_id, type, title, body, ride_id)
  values (
    v_ride.driver_id,
    'request_received',
    'New seat request',
    format(
      '%s requested a seat on your %s → %s ride.',
      v_rider_name,
      v_ride.start_label,
      v_ride.end_label
    ),
    p_ride_id
  );

  return v_request;
end;
$$;

comment on function public.request_ride(uuid) is
  'Atomically creates a pending seat request: active ride, seats available, '
  'not own ride, no duplicate active request. Notifies the driver.';

-- ---------------------------------------------------------------------------
-- respond_ride_request
-- ---------------------------------------------------------------------------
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

  insert into public.app_notifications (user_id, type, title, body, ride_id)
  values (
    v_request.rider_id,
    case when v_decision = 'accepted' then 'request_accepted' else 'request_rejected' end,
    case when v_decision = 'accepted' then 'Seat request accepted' else 'Seat request declined' end,
    format(
      'Your seat request for %s → %s was %s.',
      v_ride.start_label,
      v_ride.end_label,
      case when v_decision = 'accepted' then 'accepted' else 'declined' end
    ),
    v_ride.id
  );

  return v_request;
end;
$$;

comment on function public.respond_ride_request(uuid, text) is
  'Driver accepts or rejects a pending seat request. Acceptance atomically '
  'reserves a seat (fails when the ride is full) and notifies the rider. '
  'Contact details are never exposed before acceptance.';

revoke all on function public.request_ride(uuid) from public;
grant execute on function public.request_ride(uuid) to authenticated;
revoke all on function public.respond_ride_request(uuid, text) from public;
grant execute on function public.respond_ride_request(uuid, text) to authenticated;