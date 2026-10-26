-- Fix Profile Upsert, Permissions, and Auto-activation for Onboarding
-- Prevents "Profile not found" error during profile completion and allows direct client upsert.

-- 1. Ensure authenticated users have direct insert permission for their own profile row
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

-- 2. Ensure authenticated users can select and update their own profile
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 3. Robust complete_pilot_profile RPC function that UPSERTS profile and activates account
create or replace function public.complete_pilot_profile(
  p_full_name text,
  p_phone text default null,
  p_email text default null,
  p_avatar_url text default null,
  p_role_hint public.role_hint default 'rider'
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.profiles;
  v_uid uuid := auth.uid();
  v_email text;
  v_phone text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'Full name is required' using errcode = 'check_violation';
  end if;

  -- Fallback to auth.users contact if not explicitly provided
  select
    coalesce(nullif(trim(p_email), ''), u.email),
    coalesce(nullif(trim(p_phone), ''), u.phone)
  into v_email, v_phone
  from auth.users u
  where u.id = v_uid;

  -- Temporarily disable private field trigger check if trigger exists
  perform set_config('greencommute.allow_profile_setup', 'true', true);

  -- Upsert into public.profiles: create if missing, update if existing
  insert into public.profiles (
    id,
    full_name,
    email,
    phone,
    avatar_url,
    role_hint,
    account_status,
    verification_status,
    rating_avg,
    rating_count,
    created_at,
    updated_at
  )
  values (
    v_uid,
    trim(p_full_name),
    v_email,
    v_phone,
    nullif(trim(coalesce(p_avatar_url, '')), ''),
    p_role_hint,
    'active'::public.account_status,
    'unverified'::public.verification_status,
    0,
    0,
    timezone('utc', now()),
    timezone('utc', now())
  )
  on conflict (id) do update set
    full_name = trim(p_full_name),
    email = coalesce(nullif(trim(v_email), ''), public.profiles.email),
    phone = coalesce(nullif(trim(v_phone), ''), public.profiles.phone),
    avatar_url = coalesce(nullif(trim(p_avatar_url), ''), public.profiles.avatar_url),
    role_hint = p_role_hint,
    account_status = case
      when public.profiles.account_status in ('suspended', 'banned') then public.profiles.account_status
      else 'active'::public.account_status
    end,
    updated_at = timezone('utc', now())
  returning * into result;

  perform set_config('greencommute.allow_profile_setup', 'false', true);

  return result;
end;
$$;

comment on function public.complete_pilot_profile is
  'Completes onboarding by creating or updating profile and setting account to active.';

revoke all on function public.complete_pilot_profile from public;
grant execute on function public.complete_pilot_profile to authenticated;
