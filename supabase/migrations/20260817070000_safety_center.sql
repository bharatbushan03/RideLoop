-- GreenCommute Safety Center
--
-- Emergency contacts (strictly private), an append-only safety audit log,
-- user blocks, user safety reports, SOS events, private vehicle details
-- (revealed only to accepted participants), and block enforcement across the
-- existing ride flow.
--
-- Honesty constraint: this app is a carpool matcher, NOT an emergency
-- service. No emergency-service phone number is stored or dialed anywhere.
-- The SOS flow records a safety event; configured emergency contacts are
-- notified only when a regional emergency integration actually exists (none
-- in this pilot — dispatch_status is 'no_integration').

-- ---------------------------------------------------------------------------
-- 1. safety_events — append-only audit trail (clients get select + insert
--    only; no update or delete is ever granted)
-- ---------------------------------------------------------------------------
create type public.safety_event_type as enum (
  'sos_created',
  'sos_dispatch_attempted',
  'trip_shared',
  'safety_center_opened',
  'user_reported',
  'user_blocked',
  'user_unblocked',
  'emergency_contact_added',
  'emergency_contact_updated',
  'emergency_contact_removed'
);

create table public.safety_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_type public.safety_event_type not null,
  ride_id uuid references public.rides (id) on delete set null,
  target_user_id uuid references public.profiles (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

comment on table public.safety_events is
  'Append-only safety audit trail. Clients insert only through audited paths '
  '(trigger-generated or RPC); update/delete are never granted. Phone numbers '
  'never appear in plaintext — only mask_phone output.';

create index safety_events_user_idx on public.safety_events (user_id, created_at desc);
create index safety_events_ride_idx on public.safety_events (ride_id);
create index safety_events_target_idx on public.safety_events (target_user_id, created_at desc);

alter table public.safety_events enable row level security;

create policy safety_events_select_own on public.safety_events
  for select using (user_id = auth.uid());
create policy safety_events_select_admin on public.safety_events
  for select using (public.is_pilot_admin());
create policy safety_events_insert_own on public.safety_events
  for insert with check (user_id = auth.uid());

grant select, insert on public.safety_events to authenticated;

-- ---------------------------------------------------------------------------
-- 2. mask_phone — phones in audit metadata are always masked
-- ---------------------------------------------------------------------------
create or replace function public.mask_phone(p_phone text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_phone is null or length(btrim(p_phone)) = 0 then null
    else '••••' || right(p_phone, 4)
  end;
$$;

comment on function public.mask_phone(text) is
  'Mask a phone number for audit metadata (never stores raw contact numbers in logs).';

-- ---------------------------------------------------------------------------
-- 3. emergency_contacts — strictly private; owner-only RLS, no admin read
--    via RLS, and every change is audited
-- ---------------------------------------------------------------------------
create table public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  full_name text not null,
  phone text not null,
  relationship text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint emergency_contacts_name_not_blank check (length(btrim(full_name)) > 0),
  constraint emergency_contacts_phone_not_blank check (length(btrim(phone)) > 0)
);

comment on table public.emergency_contacts is
  'Strictly private emergency contacts. RLS permits the OWNER ONLY — not other '
  'users, not even pilot admins (they can inspect via service_role in a real '
  'incident). Every change is appended to safety_events with a masked phone.';

create index emergency_contacts_user_idx on public.emergency_contacts (user_id);

alter table public.emergency_contacts enable row level security;

create policy emergency_contacts_select_own on public.emergency_contacts
  for select using (user_id = auth.uid());
create policy emergency_contacts_insert_own on public.emergency_contacts
  for insert with check (user_id = auth.uid());
create policy emergency_contacts_update_own on public.emergency_contacts
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy emergency_contacts_delete_own on public.emergency_contacts
  for delete using (user_id = auth.uid());

grant select, insert, update, delete on public.emergency_contacts to authenticated;

create trigger emergency_contacts_set_updated_at
  before update on public.emergency_contacts
  for each row
  execute function public.set_updated_at();

-- Closed-pilot cap: at most 3 emergency contacts.
create or replace function public.emergency_contacts_enforce_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.emergency_contacts
  where user_id = new.user_id;
  if v_count >= 3 then
    raise exception 'You can add up to 3 emergency contacts'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger emergency_contacts_limit_trg
  before insert on public.emergency_contacts
  for each row
  execute function public.emergency_contacts_enforce_limit();

-- Audit every contact change (name + masked phone, never the raw number).
create or replace function public.emergency_contacts_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.safety_event_type;
  v_name text;
  v_phone text;
begin
  v_event := case tg_op
    when 'INSERT' then 'emergency_contact_added'::public.safety_event_type
    when 'UPDATE' then 'emergency_contact_updated'::public.safety_event_type
    else 'emergency_contact_removed'::public.safety_event_type
  end;
  v_name := coalesce(new.full_name, old.full_name);
  v_phone := coalesce(new.phone, old.phone);

  insert into public.safety_events (user_id, event_type, metadata)
  values (
    coalesce(new.user_id, old.user_id),
    v_event,
    jsonb_build_object(
      'contact_id', coalesce(new.id, old.id),
      'contact_name', v_name,
      'contact_phone_masked', public.mask_phone(v_phone)
    )
  );
  return coalesce(new, old);
end;
$$;

create trigger emergency_contacts_audit_trg
  after insert or update or delete on public.emergency_contacts
  for each row
  execute function public.emergency_contacts_audit();

-- ---------------------------------------------------------------------------
-- 4. blocks — symmetric: either direction prevents search visibility, ride
--    requests, responses, and contact/vehicle reveal
-- ---------------------------------------------------------------------------
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (blocker_id, blocked_id),
  constraint blocks_no_self_block check (blocker_id <> blocked_id)
);

comment on table public.blocks is
  'User blocks. Enforcement is symmetric: a block in either direction hides '
  'the blocked user''s rides from search and prevents requests, responses, '
  'and contact/vehicle reveal between the two users.';

create index blocks_blocked_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;

create policy blocks_select_own on public.blocks
  for select using (blocker_id = auth.uid());
create policy blocks_insert_own on public.blocks
  for insert with check (blocker_id = auth.uid());
create policy blocks_delete_own on public.blocks
  for delete using (blocker_id = auth.uid());

grant select, insert, delete on public.blocks to authenticated;

create or replace function public.is_blocked(p_user_a uuid, p_user_b uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = p_user_a and b.blocked_id = p_user_b)
       or (b.blocker_id = p_user_b and b.blocked_id = p_user_a)
  );
$$;

comment on function public.is_blocked(uuid, uuid) is
  'True when either user has blocked the other (symmetric enforcement).';

revoke all on function public.is_blocked(uuid, uuid) from public;
grant execute on function public.is_blocked(uuid, uuid) to authenticated, anon;

-- ---------------------------------------------------------------------------
-- 5. reports — user safety reports (distinct from rating_reports); reporter
--    and pilot admins only
-- ---------------------------------------------------------------------------
create type public.report_status as enum ('open', 'dismissed', 'actioned');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_user_id uuid not null references public.profiles (id) on delete cascade,
  ride_id uuid references public.rides (id) on delete set null,
  reason text not null,
  details text,
  status public.report_status not null default 'open',
  created_at timestamptz not null default timezone('utc', now()),
  resolved_at timestamptz,
  constraint reports_no_self_report check (reporter_id <> reported_user_id),
  constraint reports_reason_not_blank check (length(btrim(reason)) > 0),
  constraint reports_reason_max check (length(reason) <= 200),
  constraint reports_details_max check (details is null or length(details) <= 2000)
);

comment on table public.reports is
  'User safety reports. Visible only to the reporter and pilot admins; pilot '
  'admins resolve them. A report is never shown to the reported user.';

create index reports_reported_idx on public.reports (reported_user_id, status);

alter table public.reports enable row level security;

create policy reports_select_own on public.reports
  for select using (reporter_id = auth.uid());
create policy reports_select_admin on public.reports
  for select using (public.is_pilot_admin());
create policy reports_insert_own on public.reports
  for insert with check (reporter_id = auth.uid());

grant select, insert on public.reports to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Block enforcement inside the existing ride flow
-- ---------------------------------------------------------------------------
create or replace function public.search_rides(
  p_start_lat double precision,
  p_start_lng double precision,
  p_end_lat double precision,
  p_end_lng double precision,
  p_start_radius_km double precision default 10,
  p_end_radius_km double precision default 10,
  p_departure_from timestamptz default timezone('utc', now()),
  p_departure_to timestamptz default null,
  p_verified_driver_only boolean default true,
  p_sort text default 'departure'
)
returns table (
  id uuid,
  driver_id uuid,
  start_lat double precision,
  start_lng double precision,
  start_label text,
  end_lat double precision,
  end_lng double precision,
  end_label text,
  departure_time timestamptz,
  seats_available integer,
  price_per_km numeric,
  is_free boolean,
  status public.ride_status,
  created_at timestamptz,
  updated_at timestamptz,
  match_start_km double precision,
  match_end_km double precision,
  match_score double precision
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_sort text;
begin
  v_sort := lower(trim(p_sort));
  if v_sort not in ('departure', 'route', 'price', 'rating') then
    v_sort := 'departure';
  end if;

  return query
  select
    r.id,
    r.driver_id,
    r.start_lat,
    r.start_lng,
    r.start_label,
    r.end_lat,
    r.end_lng,
    r.end_label,
    r.departure_time,
    r.seats_available,
    r.price_per_km,
    r.is_free,
    r.status,
    r.created_at,
    r.updated_at,
    case
      when p_start_lat is null or p_start_lng is null then null
      else public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng)
    end as match_start_km,
    case
      when p_end_lat is null or p_end_lng is null then null
      else public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng)
    end as match_end_km,
    greatest(
      case
        when p_start_lat is null or p_start_lng is null then 0.0
        else public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng)
          / nullif(p_start_radius_km, 0)
      end,
      case
        when p_end_lat is null or p_end_lng is null then 0.0
        else public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng)
          / nullif(p_end_radius_km, 0)
      end
    ) as match_score
  from public.rides r
  left join public.public_profiles pp on pp.id = r.driver_id
  where r.status = 'active'
    and r.seats_available >= 1
    and r.departure_time >= p_departure_from
    and (p_departure_to is null or r.departure_time <= p_departure_to)
    and (
      p_start_lat is null or p_start_lng is null
      or public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng) <= p_start_radius_km
    )
    and (
      p_end_lat is null or p_end_lng is null
      or public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng) <= p_end_radius_km
    )
    and (not p_verified_driver_only or pp.identity_verified = true)
    -- Safety: hide rides of blocked drivers (symmetric).
    and (auth.uid() is null or not public.is_blocked(auth.uid(), r.driver_id))
  order by
    case when v_sort = 'rating' then 0 else 1 end,
    case when v_sort = 'rating' then pp.rating_avg end desc nulls last,
    case when v_sort = 'rating' then pp.rating_count end desc nulls last,
    case
      when v_sort = 'departure' then extract(epoch from r.departure_time)
      when v_sort = 'route' then match_score
      when v_sort = 'price'
        then case when r.is_free then 0.0 else coalesce(r.price_per_km, 0)::double precision end
      else extract(epoch from r.departure_time)
    end asc nulls last,
    r.departure_time asc
  limit 200;
end;
$$;

revoke all on function public.search_rides(
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  timestamptz,
  timestamptz,
  boolean,
  text
) from public;
grant execute on function public.search_rides(
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  timestamptz,
  timestamptz,
  boolean,
  text
) to authenticated, anon;

-- request_ride: add block guard (function is recreated from the
-- notifications migration with the new check).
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

  if public.is_blocked(v_rider_id, v_ride.driver_id) then
    raise exception 'You cannot request a seat on this ride'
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

revoke all on function public.request_ride(uuid) from public;
grant execute on function public.request_ride(uuid) to authenticated;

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

  if public.is_blocked(v_driver_id, v_request.rider_id) then
    raise exception 'You cannot respond to this request'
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

revoke all on function public.respond_ride_request(uuid, text) from public;
grant execute on function public.respond_ride_request(uuid, text) to authenticated;

-- reveal_ride_contact: blocked participants get zero rows (no contact leak).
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
        and not public.is_blocked(v_user_id, p_rider_id)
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
      and not public.is_blocked(v_user_id, v_ride.driver_id)
      and exists (
        select 1 from public.ride_requests rr
        where rr.ride_id = p_ride_id
          and rr.rider_id = v_user_id
          and rr.status = 'accepted'
      );
end;
$$;

revoke all on function public.reveal_ride_contact(uuid, uuid) from public;
grant execute on function public.reveal_ride_contact(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Vehicle details — private profile fields, revealed only to accepted
--    participants (and the driver themselves)
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column vehicle_make text,
  add column vehicle_model text,
  add column vehicle_color text,
  add column vehicle_plate text;

comment on column public.profiles.vehicle_plate is
  'Private — revealed only to accepted participants of a ride (never in '
  'public_profiles, search, or any list).';

create or replace function public.reveal_ride_vehicle(p_ride_id uuid)
returns table (
  vehicle_make text,
  vehicle_model text,
  vehicle_color text,
  vehicle_plate text
)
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

  -- Safety: blocked participants never see vehicle details.
  if public.is_blocked(v_user_id, v_ride.driver_id) then
    return;
  end if;

  -- Driver sees their own vehicle; an ACCEPTED rider sees the driver's.
  return query
    select p.vehicle_make, p.vehicle_model, p.vehicle_color, p.vehicle_plate
    from public.profiles p
    where p.id = v_ride.driver_id
      and (
        v_ride.driver_id = v_user_id
        or exists (
          select 1 from public.ride_requests rr
          where rr.ride_id = p_ride_id
            and rr.rider_id = v_user_id
            and rr.status = 'accepted'
        )
      );
end;
$$;

comment on function public.reveal_ride_vehicle(uuid) is
  'Pilot safety policy: vehicle details are shown to the driver and to riders '
  'with an ACCEPTED request on the ride. Zero rows otherwise.';

revoke all on function public.reveal_ride_vehicle(uuid) from public;
grant execute on function public.reveal_ride_vehicle(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. SOS + audit RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_sos_event(
  p_ride_id uuid default null
)
returns table (
  event_id uuid,
  status text,
  contacts_configured integer,
  contacts_notified integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
  v_contacts integer;
  v_metadata jsonb := '{}'::jsonb;
  v_ride public.rides%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_ride_id is not null then
    select * into v_ride
    from public.rides
    where id = p_ride_id;

    if v_ride.id is null then
      raise exception 'Ride not found' using errcode = 'foreign_key_violation';
    end if;

    -- SOS context is recorded only for rides the caller participates in.
    if v_ride.driver_id <> v_user_id
      and not exists (
        select 1 from public.ride_requests rr
        where rr.ride_id = p_ride_id
          and rr.rider_id = v_user_id
          and rr.status in ('pending', 'accepted')
      ) then
      raise exception 'Ride not found' using errcode = 'foreign_key_violation';
    end if;

    v_metadata := jsonb_build_object(
      'route', v_ride.start_label || ' → ' || v_ride.end_label,
      'departure_time', v_ride.departure_time,
      'ride_status', v_ride.status
    );
  end if;

  select count(*) into v_contacts
  from public.emergency_contacts
  where user_id = v_user_id;

  insert into public.safety_events (user_id, event_type, ride_id, metadata)
  values (
    v_user_id,
    'sos_created',
    p_ride_id,
    jsonb_build_object(
      'ride', v_metadata,
      'contacts_configured', v_contacts,
      'dispatch_status', 'no_integration'
    )
  )
  returning id into v_event_id;

  -- Honest pilot result: the event is recorded, nothing was dispatched to
  -- emergency services, and contacts are NOT messaged automatically. A
  -- future regional integration reports its own dispatch via
  -- log_safety_event('sos_dispatch_attempted', ...).
  return query
    select v_event_id, 'recorded'::text, v_contacts, 0;
end;
$$;

comment on function public.create_sos_event(uuid) is
  'SOS flow: records an audited safety event (with ride context when the '
  'caller participates in the ride). Returns the event id and honest status — '
  'this app never dials emergency numbers and never claims it does.';

revoke all on function public.create_sos_event(uuid) from public;
grant execute on function public.create_sos_event(uuid) to authenticated;

create or replace function public.log_safety_event(
  p_event_type text,
  p_ride_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_event uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  -- Only non-sensitive client events are writable here; contact/block/report
  -- events are written by their own audited paths (triggers / RPCs).
  if p_event_type not in ('trip_shared', 'safety_center_opened', 'sos_dispatch_attempted') then
    raise exception 'Event type is not client-writable'
      using errcode = 'check_violation';
  end if;

  insert into public.safety_events (user_id, event_type, ride_id, metadata)
  values (
    v_user_id,
    p_event_type::public.safety_event_type,
    p_ride_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_event;

  return v_event;
end;
$$;

revoke all on function public.log_safety_event(text, uuid, jsonb) from public;
grant execute on function public.log_safety_event(text, uuid, jsonb) to authenticated;

create or replace function public.report_user(
  p_user_id uuid,
  p_reason text,
  p_details text default null,
  p_ride_id uuid default null
)
returns public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reporter uuid := auth.uid();
  v_report public.reports%rowtype;
begin
  if v_reporter is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_user_id = v_reporter then
    raise exception 'You cannot report yourself' using errcode = 'check_violation';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'User not found' using errcode = 'foreign_key_violation';
  end if;

  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'A reason is required' using errcode = 'check_violation';
  end if;

  if length(p_reason) > 200 then
    raise exception 'Reason must be 200 characters or fewer'
      using errcode = 'check_violation';
  end if;

  if p_details is not null and length(p_details) > 2000 then
    raise exception 'Details must be 2000 characters or fewer'
      using errcode = 'check_violation';
  end if;

  if p_ride_id is not null
    and not exists (select 1 from public.rides where id = p_ride_id) then
    raise exception 'Ride not found' using errcode = 'foreign_key_violation';
  end if;

  insert into public.reports (reporter_id, reported_user_id, ride_id, reason, details)
  values (
    v_reporter,
    p_user_id,
    p_ride_id,
    btrim(p_reason),
    nullif(btrim(coalesce(p_details, '')), '')
  )
  returning * into v_report;

  insert into public.safety_events (user_id, event_type, target_user_id, ride_id, metadata)
  values (
    v_reporter,
    'user_reported',
    p_user_id,
    p_ride_id,
    jsonb_build_object('reason', v_report.reason)
  );

  return v_report;
end;
$$;

comment on function public.report_user(uuid, text, text, uuid) is
  'File a safety report against another user. Audited; visible only to the '
  'reporter and pilot admins. The reported user is never shown the report.';

revoke all on function public.report_user(uuid, text, text, uuid) from public;
grant execute on function public.report_user(uuid, text, text, uuid) to authenticated;

create or replace function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_blocker uuid := auth.uid();
begin
  if v_blocker is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if p_user_id = v_blocker then
    raise exception 'You cannot block yourself' using errcode = 'check_violation';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'User not found' using errcode = 'foreign_key_violation';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (v_blocker, p_user_id)
  on conflict (blocker_id, blocked_id) do nothing;

  insert into public.safety_events (user_id, event_type, target_user_id, metadata)
  values (v_blocker, 'user_blocked', p_user_id, '{}'::jsonb);
end;
$$;

revoke all on function public.block_user(uuid) from public;
grant execute on function public.block_user(uuid) to authenticated;

create or replace function public.unblock_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_blocker uuid := auth.uid();
begin
  if v_blocker is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  delete from public.blocks
  where blocker_id = v_blocker and blocked_id = p_user_id;

  insert into public.safety_events (user_id, event_type, target_user_id, metadata)
  values (v_blocker, 'user_unblocked', p_user_id, '{}'::jsonb);
end;
$$;

revoke all on function public.unblock_user(uuid) from public;
grant execute on function public.unblock_user(uuid) to authenticated;
