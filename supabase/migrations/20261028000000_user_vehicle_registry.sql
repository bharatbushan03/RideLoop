-- Keep every vehicle a user registers. Records are intentionally never deleted.

create table if not exists public.user_vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  make text not null,
  model text not null,
  year text,
  color text,
  category text not null default '4_wheeler',
  plate_number text not null,
  verification_status public.verification_status not null default 'pending',
  document_url text,
  document_url_back text,
  verified_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint user_vehicles_make_not_blank check (length(btrim(make)) > 0),
  constraint user_vehicles_model_not_blank check (length(btrim(model)) > 0),
  constraint user_vehicles_plate_not_blank check (length(btrim(plate_number)) > 0),
  constraint user_vehicles_category_valid check (category in ('2_wheeler', '4_wheeler')),
  unique (user_id, plate_number)
);

alter table public.user_vehicles
  add column if not exists category text not null default '4_wheeler';
alter table public.user_vehicles
  drop constraint if exists user_vehicles_category_valid;
alter table public.user_vehicles
  add constraint user_vehicles_category_valid check (category in ('2_wheeler', '4_wheeler'));

create index if not exists user_vehicles_user_created_idx
  on public.user_vehicles (user_id, created_at);

create trigger user_vehicles_updated_at
  before update on public.user_vehicles
  for each row execute function public.set_updated_at();

alter table public.user_vehicles enable row level security;

drop policy if exists user_vehicles_select_own on public.user_vehicles;
create policy user_vehicles_select_own on public.user_vehicles
  for select using (user_id = auth.uid());

drop policy if exists user_vehicles_insert_own on public.user_vehicles;
create policy user_vehicles_insert_own on public.user_vehicles
  for insert with check (user_id = auth.uid());

drop policy if exists user_vehicles_update_own on public.user_vehicles;
create policy user_vehicles_update_own on public.user_vehicles
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke delete on public.user_vehicles from authenticated;
grant select, insert, update on public.user_vehicles to authenticated;

insert into public.user_vehicles (
  user_id, make, model, year, color, category, plate_number, verification_status,
  document_url, document_url_back, verified_at
)
select
  dv.user_id,
  coalesce(dv.metadata ->> 'make', 'Unknown'),
  coalesce(dv.metadata ->> 'model', 'Vehicle'),
  dv.metadata ->> 'year',
  dv.metadata ->> 'color',
  coalesce(dv.metadata ->> 'category', '4_wheeler'),
  upper(trim(dv.metadata ->> 'plateNumber')),
  dv.status,
  dv.document_url,
  dv.document_url_back,
  dv.verified_at
from public.driver_verifications dv
where dv.verification_type = 'vehicle'
  and nullif(trim(dv.metadata ->> 'plateNumber'), '') is not null
on conflict (user_id, plate_number) do nothing;

create or replace function public.sync_driver_vehicle_registry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.verification_type = 'vehicle'
     and nullif(trim(new.metadata ->> 'plateNumber'), '') is not null then
    insert into public.user_vehicles (
      user_id, make, model, year, color, category, plate_number, verification_status,
      document_url, document_url_back, verified_at
    )
    values (
      new.user_id,
      coalesce(new.metadata ->> 'make', 'Unknown'),
      coalesce(new.metadata ->> 'model', 'Vehicle'),
      new.metadata ->> 'year',
      new.metadata ->> 'color',
      coalesce(new.metadata ->> 'category', '4_wheeler'),
      upper(trim(new.metadata ->> 'plateNumber')),
      new.status,
      new.document_url,
      new.document_url_back,
      new.verified_at
    )
    on conflict (user_id, plate_number) do update
    set make = excluded.make,
        model = excluded.model,
        year = excluded.year,
        color = excluded.color,
        category = excluded.category,
        verification_status = excluded.verification_status,
        document_url = excluded.document_url,
        document_url_back = excluded.document_url_back,
        verified_at = excluded.verified_at,
        updated_at = timezone('utc', now());
  end if;
  return new;
end;
$$;

drop trigger if exists driver_verifications_sync_vehicle_registry on public.driver_verifications;
create trigger driver_verifications_sync_vehicle_registry
  after insert or update on public.driver_verifications
  for each row execute function public.sync_driver_vehicle_registry();
