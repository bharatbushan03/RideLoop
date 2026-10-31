-- The live complete_ride function still rejected anything that was not
-- 'active'. Start ride moves a ride to in_progress, and End ride is only
-- shown in that state, so drivers could not finish a ride they had started.

begin;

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

revoke all on function public.complete_ride(uuid) from public;
grant execute on function public.complete_ride(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
