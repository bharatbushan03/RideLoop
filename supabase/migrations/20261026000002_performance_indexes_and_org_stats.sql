-- Performance support for the existing mobile and admin query paths.
--
-- These indexes match the filters already enforced by the API/RPCs. They do
-- not change tenant scoping, booking atomicity, or row-level security.

create index if not exists rides_org_active_departure_idx
  on public.rides (organization_id, departure_time)
  where status = 'active' and seats_available > 0;

create index if not exists rides_driver_departure_idx
  on public.rides (driver_id, departure_time desc);

create index if not exists ride_requests_rider_status_created_idx
  on public.ride_requests (rider_id, status, created_at desc);

create index if not exists app_notifications_user_unread_idx
  on public.app_notifications (user_id, created_at desc)
  where read_at is null;

-- The previous admin organizations endpoint downloaded every profile, ride,
-- role, and request to calculate per-organization counts in Node. Keep that
-- aggregation in PostgreSQL and return only the rows the console displays.
create or replace function public.admin_organization_stats(p_organization_id uuid default null)
returns table (
  id uuid,
  name text,
  status text,
  transport_hub text,
  location text,
  users bigint,
  active_rides bigint,
  admins bigint,
  bookings bigint,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    o.id,
    o.name,
    o.status,
    o.transport_hub,
    coalesce(o.transport_hub, nullif(o.config ->> 'location', ''), '—') as location,
    (
      select count(*)
      from public.profiles p
      where p.organization_id = o.id
    ) as users,
    (
      select count(*)
      from public.rides r
      where r.organization_id = o.id
        and r.status = 'active'
    ) as active_rides,
    (
      select count(*)
      from public.user_roles ur
      join public.profiles p on p.id = ur.user_id
      where p.organization_id = o.id
        and ur.role in ('admin', 'moderator')
    ) as admins,
    (
      select count(*)
      from public.ride_requests rr
      join public.rides r on r.id = rr.ride_id
      where r.organization_id = o.id
    ) as bookings,
    o.created_at,
    o.updated_at
  from public.organizations o
  where p_organization_id is null or o.id = p_organization_id
  order by o.created_at desc;
$$;

revoke all on function public.admin_organization_stats(uuid) from public;
grant execute on function public.admin_organization_stats(uuid) to service_role;
