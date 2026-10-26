-- GreenCommute closed-pilot schema: extensions, enums, shared helpers
-- Timestamp: 20250812120000

create extension if not exists "pgcrypto";

do $$
begin
  if not exists (select 1 from pg_type where typname = 'role_hint') then
    create type public.role_hint as enum ('driver', 'rider', 'both');
  end if;

  if not exists (select 1 from pg_type where typname = 'verification_status') then
    create type public.verification_status as enum (
      'unverified',
      'pending',
      'verified',
      'rejected'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'account_status') then
    create type public.account_status as enum (
      'invited',
      'active',
      'suspended',
      'banned'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'ride_status') then
    create type public.ride_status as enum ('active', 'completed', 'cancelled');
  end if;

  if not exists (select 1 from pg_type where typname = 'ride_request_status') then
    create type public.ride_request_status as enum (
      'pending',
      'accepted',
      'rejected',
      'cancelled'
    );
  end if;
end
$$;

-- Generic updated_at maintenance
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'Sets updated_at to UTC now() on row updates.';
