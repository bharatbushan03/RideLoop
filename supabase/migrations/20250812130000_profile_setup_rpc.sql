-- Profile completion RPC + avatar storage for closed-pilot onboarding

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

  return result;
end;
$$;

comment on function public.complete_pilot_profile is
  'Completes closed-pilot onboarding: sets profile fields and activates invited accounts.';

revoke all on function public.complete_pilot_profile from public;
grant execute on function public.complete_pilot_profile to authenticated;

-- Avatar storage bucket (local + hosted)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy avatars_select_public
  on storage.objects
  for select
  to public
  using (bucket_id = 'avatars');

create policy avatars_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy avatars_update_own
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy avatars_delete_own
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
