-- Store organization branding separately from member profile avatars.
alter table public.organizations
  add column if not exists logo_url text;

comment on column public.organizations.logo_url is
  'Admin-managed organization logo URL. This is separate from profiles.avatar_url.';

drop function if exists public.admin_organization_stats(uuid);

create or replace function public.admin_organization_stats(p_organization_id uuid default null)
returns table (
  id uuid,
  name text,
  status text,
  logo_url text,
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
    o.logo_url,
    o.transport_hub,
    coalesce(o.transport_hub, nullif(o.config ->> 'location', ''), '—') as location,
    (select count(*) from public.profiles p where p.organization_id = o.id) as users,
    (select count(*) from public.rides r where r.organization_id = o.id and r.status = 'active') as active_rides,
    (
      select count(*)
      from public.user_roles ur
      join public.profiles p on p.id = ur.user_id
      where p.organization_id = o.id and ur.role in ('admin', 'moderator')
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
