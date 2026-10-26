-- GreenCommute profiles (1:1 with auth.users)
-- Private verification / account fields are never exposed via public_profiles.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  email text,
  avatar_url text,
  role_hint public.role_hint not null default 'rider',
  verification_status public.verification_status not null default 'unverified',
  rating_avg numeric(3, 2) not null default 0
    constraint profiles_rating_avg_range check (rating_avg >= 0 and rating_avg <= 5),
  rating_count integer not null default 0
    constraint profiles_rating_count_nonnegative check (rating_count >= 0),
  account_status public.account_status not null default 'invited',
  pilot_cohort text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.profiles is
  'Closed-pilot user profiles. verification_status and account_status are private.';

comment on column public.profiles.verification_status is
  'Private verification state — never expose via public APIs or views.';

create index profiles_account_status_idx on public.profiles (account_status);
create index profiles_role_hint_idx on public.profiles (role_hint);
create index profiles_rating_avg_idx on public.profiles (rating_avg desc);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- Auto-create profile when auth user is created
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, account_status)
  values (
    new.id,
    new.email,
    nullif(coalesce(new.raw_user_meta_data->>'full_name', ''), ''),
    case
      when coalesce(new.raw_user_meta_data->>'account_status', '') = 'active' then 'active'::public.account_status
      else 'invited'::public.account_status
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Safe public projection (bypasses RLS as owner; exposes only non-sensitive columns)
create or replace view public.public_profiles
with (security_invoker = false)
as
select
  p.id,
  p.full_name,
  p.avatar_url,
  p.role_hint,
  p.rating_avg,
  p.rating_count
from public.profiles p
where p.account_status = 'active';

comment on view public.public_profiles is
  'Public-safe profile fields for ride browsing. Omits phone, email, verification, and account status.';

grant select on public.public_profiles to authenticated, anon;
