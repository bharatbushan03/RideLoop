-- Ride seat requests from riders to driver-offered rides

create table public.ride_requests (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  rider_id uuid not null references public.profiles (id) on delete cascade,
  status public.ride_request_status not null default 'pending',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
  -- rider ≠ driver enforced in validate_ride_request() (CHECK cannot use subqueries)
);

comment on table public.ride_requests is
  'Rider requests for seats on an offered ride. Matching automation comes later.';

-- At most one active (pending/accepted) request per rider per ride
create unique index ride_requests_unique_active
  on public.ride_requests (ride_id, rider_id)
  where status in ('pending', 'accepted');

create index ride_requests_ride_id_idx on public.ride_requests (ride_id);
create index ride_requests_rider_id_idx on public.ride_requests (rider_id);
create index ride_requests_status_idx on public.ride_requests (status);
create index ride_requests_ride_status_idx on public.ride_requests (ride_id, status);

create trigger ride_requests_set_updated_at
  before update on public.ride_requests
  for each row
  execute function public.set_updated_at();

-- Keep seats_available in sync when requests are accepted / un-accepted
create or replace function public.sync_seats_on_request_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  current_seats integer;
  ride_status public.ride_status;
begin
  if tg_op = 'INSERT' then
    if new.status = 'accepted' then
      select seats_available, status
        into current_seats, ride_status
      from public.rides
      where id = new.ride_id
      for update;

      if ride_status is distinct from 'active' then
        raise exception 'Cannot accept a request on a non-active ride'
          using errcode = 'check_violation';
      end if;

      if current_seats < 1 then
        raise exception 'No seats available on this ride'
          using errcode = 'check_violation';
      end if;

      update public.rides
      set seats_available = seats_available - 1
      where id = new.ride_id;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.status is not distinct from new.status then
      return new;
    end if;

    select seats_available, status
      into current_seats, ride_status
    from public.rides
    where id = new.ride_id
    for update;

    -- Accepting: consume a seat
    if old.status <> 'accepted' and new.status = 'accepted' then
      if ride_status is distinct from 'active' then
        raise exception 'Cannot accept a request on a non-active ride'
          using errcode = 'check_violation';
      end if;
      if current_seats < 1 then
        raise exception 'No seats available on this ride'
          using errcode = 'check_violation';
      end if;
      update public.rides
      set seats_available = seats_available - 1
      where id = new.ride_id;
    end if;

    -- Leaving accepted (cancel / reject after accept): restore a seat if ride still active/completed
    if old.status = 'accepted' and new.status <> 'accepted' then
      update public.rides
      set seats_available = seats_available + 1
      where id = new.ride_id;
    end if;

    return new;
  end if;

  return new;
end;
$$;

create trigger ride_requests_sync_seats
  after insert or update of status on public.ride_requests
  for each row
  execute function public.sync_seats_on_request_status();

-- Validate rider is not the driver, ride is active, rider account active
create or replace function public.validate_ride_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ride_driver uuid;
  ride_status public.ride_status;
  rider_account public.account_status;
begin
  select driver_id, status into ride_driver, ride_status
  from public.rides
  where id = new.ride_id;

  if ride_driver is null then
    raise exception 'Ride not found' using errcode = 'foreign_key_violation';
  end if;

  if new.rider_id = ride_driver then
    raise exception 'Drivers cannot request a seat on their own ride'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'INSERT' and new.status = 'pending' and ride_status is distinct from 'active' then
    raise exception 'Requests can only be created for active rides'
      using errcode = 'check_violation';
  end if;

  select account_status into rider_account
  from public.profiles
  where id = new.rider_id;

  if rider_account is distinct from 'active' then
    raise exception 'Only active pilot accounts can request rides'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger ride_requests_validate
  before insert or update on public.ride_requests
  for each row
  execute function public.validate_ride_request();
