-- Restore and expose the driver start-ride RPC. Some remote databases recorded
-- the original notifications migration without creating this function.

begin;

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

revoke all on function public.start_ride(uuid) from public;
grant execute on function public.start_ride(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
