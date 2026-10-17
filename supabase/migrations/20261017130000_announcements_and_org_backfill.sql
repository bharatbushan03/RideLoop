-- Drop the recursive profiles policy if a database still has it.
drop policy if exists profiles_select_own_or_org on public.profiles;

-- When the pilot has one active organization, members created before the
-- organization picker still belong on that organization's admin console.
update public.profiles
set
  organization_id = (
    select id
    from public.organizations
    where status = 'active'
    order by created_at
    limit 1
  ),
  updated_at = timezone('utc', now())
where organization_id is null
  and (select count(*) from public.organizations where status = 'active') = 1;

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  title text not null,
  body text not null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default timezone('utc', now()),
  constraint announcements_title_length check (char_length(btrim(title)) between 1 and 120),
  constraint announcements_body_length check (char_length(btrim(body)) between 1 and 2000)
);

create index if not exists announcements_org_created_idx
  on public.announcements (organization_id, created_at desc);

alter table public.announcements enable row level security;

drop policy if exists announcements_select_visible on public.announcements;
create policy announcements_select_visible
  on public.announcements
  for select
  to authenticated
  using (
    organization_id is null
    or organization_id = (
      select p.organization_id from public.profiles p where p.id = auth.uid()
    )
  );

grant select on public.announcements to authenticated;
grant all on public.announcements to service_role;
