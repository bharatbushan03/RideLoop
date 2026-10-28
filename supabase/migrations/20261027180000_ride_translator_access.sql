-- Read-only translator authorization on the existing ride lifecycle.
-- No ride data, statuses, pickup RPCs, or existing RLS policies are replaced.
begin;

create or replace function public.ride_translator_access(
  p_ride_id uuid,
  p_request_id uuid default null
)
returns table (
  ride_id uuid,
  request_id uuid,
  organization_id uuid,
  participant_role text,
  ride_status text,
  request_status text,
  pickup_status text,
  picked_up_at timestamptz,
  driver_confirmed boolean,
  started_at timestamptz,
  completed_at timestamptz,
  eligible boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, rr.id, r.organization_id,
    case when r.driver_id = auth.uid() then 'driver' else 'rider' end,
    r.status::text, rr.status::text, pp.pickup_status, pp.picked_up_at,
    coalesce(pp.confirmed_by = r.driver_id, false), r.started_at, r.completed_at,
    coalesce(
      r.status::text = 'in_progress'
      and r.started_at is not null and r.started_at <= now()
      and r.completed_at is null
      and rr.status::text = 'accepted'
      and pp.pickup_status = 'picked_up'
      and pp.picked_up_at is not null and pp.picked_up_at <= now()
      and pp.confirmed_by = r.driver_id
      and pp.organization_id = r.organization_id,
      false
    )
  from public.rides r
  join public.ride_requests rr on rr.ride_id = r.id
  join public.profiles driver on driver.id = r.driver_id
  join public.profiles rider on rider.id = rr.rider_id
  join public.organizations org on org.id = r.organization_id
  left join public.ride_pickup_points pp
    on pp.request_id = rr.id and pp.ride_id = r.id and pp.rider_id = rr.rider_id
  where r.id = p_ride_id
    and (p_request_id is null or rr.id = p_request_id)
    and auth.uid() is not null
    and (auth.uid() = r.driver_id or auth.uid() = rr.rider_id)
    and r.driver_id <> rr.rider_id
    and driver.organization_id = r.organization_id
    and rider.organization_id = r.organization_id
    and org.status = 'active'
    and driver.account_status = 'active' and rider.account_status = 'active'
    and public.user_role(driver.id) = 'user'
    and public.user_role(rider.id) = 'user'
    and public.is_user_pilot_allowed(driver.id)
    and public.is_user_pilot_allowed(rider.id)
    and not public.is_blocked(driver.id, rider.id)
  order by rr.created_at, rr.id;
$$;

comment on function public.ride_translator_access(uuid, uuid) is
  'Single-snapshot, participant-only translator eligibility. Requires in_progress plus the assigned driver as the authoritative pickup confirmer. A rider-only confirmation never unlocks translation.';
revoke all on function public.ride_translator_access(uuid, uuid) from public, anon;
grant execute on function public.ride_translator_access(uuid, uuid) to authenticated;

-- Private broadcasts carry only transient translated turns from the API. There
-- is deliberately no INSERT policy for clients to impersonate another speaker.
create or replace function public.can_receive_ride_translation(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_topic ~ '^ride-translator:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then exists (
      select 1 from public.ride_translator_access(
        split_part(p_topic, ':', 2)::uuid, split_part(p_topic, ':', 3)::uuid
      ) a where a.eligible
    )
    else false
  end;
$$;
revoke all on function public.can_receive_ride_translation(text) from public, anon;
grant execute on function public.can_receive_ride_translation(text) to authenticated;

create policy ride_translator_broadcast_read
  on realtime.messages for select to authenticated
  using (extension = 'broadcast' and public.can_receive_ride_translation(realtime.topic()));

-- Booking changes invalidate the existing ride-scoped client subscription too.
do $$
begin
  alter publication supabase_realtime add table public.ride_requests;
exception when duplicate_object or undefined_object then null;
end;
$$;

notify pgrst, 'reload schema';
commit;
