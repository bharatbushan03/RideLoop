-- Upcoming includes rides the driver has started (in_progress). Cancel used to
-- reject anything that was not still 'active', so those rides showed a Cancel
-- button and then failed with "Only active rides can be cancelled".

begin;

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

  -- Upcoming covers scheduled rides and rides that have already started.
  -- Completed and cancelled rides stay terminal.
  if v_ride.status not in ('active', 'in_progress') then
    raise exception 'Only upcoming rides can be cancelled'
      using errcode = 'check_violation';
  end if;

  -- Fires rides_notify_status_change: voids pending/accepted requests and
  -- notifies those riders (ride_cancelled). Live location cleanup runs on
  -- the status change as well.
  update public.rides
  set status = 'cancelled'
  where id = p_ride_id
  returning * into v_ride;

  return v_ride;
end;
$$;

comment on function public.cancel_ride(uuid) is
  'Driver cancels an upcoming ride (active or in_progress). Voids all '
  'pending/accepted requests and notifies affected riders (ride_cancelled).';

revoke all on function public.cancel_ride(uuid) from public;
grant execute on function public.cancel_ride(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
