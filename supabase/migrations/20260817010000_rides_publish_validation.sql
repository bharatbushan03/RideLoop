-- Harden ride publishing rules at the database level so an invalid ride can never be inserted.
-- Enforces (for active rides, on client-driven writes):
--   * seats_available >= 1
--   * departure_time in the future
--   * free rides have no price_per_km (belt & braces — CHECK constraint already covers the XOR)
--   * price_per_km is never negative (belt & braces — CHECK constraint already covers this)
-- Nested writes (pg_trigger_depth() > 0) are skipped so the ride_requests seat-sync trigger
-- can legitimately decrement seats_available to 0 as seats are accepted.

create or replace function public.validate_ride_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only publishing-state writes are validated. Completed/cancelled rides are historical.
  if new.status is distinct from 'active' then
    return new;
  end if;

  if new.seats_available < 1 then
    raise exception 'Seats available must be at least 1' using errcode = 'check_violation';
  end if;

  if new.departure_time <= timezone('utc', now()) then
    raise exception 'Departure time must be in the future' using errcode = 'check_violation';
  end if;

  if new.is_free and new.price_per_km is not null then
    raise exception 'Free rides cannot carry a price per km' using errcode = 'check_violation';
  end if;

  if not new.is_free and new.price_per_km is not null and new.price_per_km < 0 then
    raise exception 'Price per km cannot be negative' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

comment on function public.validate_ride_publish() is
  'Rejects invalid active rides: seats below 1, past departure, free rides with a price, negative prices.';

create trigger rides_validate_publish
  before insert or update of status, seats_available, departure_time, is_free, price_per_km
  on public.rides
  for each row
  when (new.status = 'active' and pg_trigger_depth() = 0)
  execute function public.validate_ride_publish();

-- Public profile exposure safety net: the public_profiles view is the only ride-adjacent
-- identity source. Assert it never exposes phone / email / verification internals.
do $$
declare
  leaked text;
begin
  select string_agg(column_name, ', ' order by column_name)
    into leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'public_profiles'
    and column_name in ('phone', 'email', 'verification_status', 'account_status');

  if leaked is not null then
    raise exception 'public_profiles must not expose private columns: %', leaked;
  end if;
end
$$;