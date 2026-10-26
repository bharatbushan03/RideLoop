-- Allow complete_pilot_profile RPC to activate invited accounts

create or replace function public.protect_profile_private_fields()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'authenticated'
    and current_setting('greencommute.allow_profile_setup', true) is distinct from 'true' then
    new.verification_status := old.verification_status;
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;
    new.account_status := old.account_status;
  end if;
  return new;
end;
$$;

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
  current_status public.account_status;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'Full name is required' using errcode = 'check_violation';
  end if;

  select account_status into current_status
  from public.profiles
  where id = auth.uid();

  if current_status is null then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if current_status in ('suspended', 'banned') then
    raise exception 'Account is disabled' using errcode = '42501';
  end if;

  perform set_config('greencommute.allow_profile_setup', 'true', true);

  update public.profiles
  set
    full_name = trim(p_full_name),
    phone = nullif(trim(coalesce(p_phone, '')), ''),
    email = nullif(trim(coalesce(p_email, '')), ''),
    avatar_url = nullif(trim(coalesce(p_avatar_url, '')), ''),
    role_hint = p_role_hint,
    account_status = case
      when account_status = 'invited' then 'active'::public.account_status
      else account_status
    end,
    updated_at = timezone('utc', now())
  where id = auth.uid()
  returning * into result;

  perform set_config('greencommute.allow_profile_setup', 'false', true);

  return result;
end;
$$;
