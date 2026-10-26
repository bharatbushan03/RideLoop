-- Allow verification sync trigger to update profiles.verification_status
-- while still blocking self-elevation from authenticated clients.

create or replace function public.protect_profile_private_fields()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'authenticated'
    and current_setting('greencommute.allow_profile_setup', true) is distinct from 'true'
    and current_setting('greencommute.sync_verification_status', true) is distinct from 'true' then
    new.verification_status := old.verification_status;
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;
    new.account_status := old.account_status;
  end if;
  return new;
end;
$$;

create or replace function public.sync_profile_verification_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  latest_status public.verification_status;
  target_user_id uuid;
begin
  target_user_id := coalesce(new.user_id, old.user_id);

  select iv.status into latest_status
  from public.identity_verifications iv
  where iv.user_id = target_user_id
  order by iv.created_at desc
  limit 1;

  if latest_status is not null then
    perform set_config('greencommute.sync_verification_status', 'true', true);

    update public.profiles
    set verification_status = latest_status, updated_at = timezone('utc', now())
    where id = target_user_id;

    perform set_config('greencommute.sync_verification_status', 'false', true);
  end if;

  return coalesce(new, old);
end;
$$;

-- Backfill profiles that drifted out of sync during pilot testing
update public.profiles p
set verification_status = iv.status, updated_at = timezone('utc', now())
from (
  select distinct on (user_id) user_id, status
  from public.identity_verifications
  order by user_id, created_at desc
) iv
where p.id = iv.user_id
  and p.verification_status is distinct from iv.status;
