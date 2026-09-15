-- Background checks remain available as legacy records, but are no longer
-- required for driver verification or ride publishing.

create or replace function public.driver_verification_complete(p_user_id uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  id_status public.verification_status;
  item_type public.driver_verification_type;
  item_ok boolean;
begin
  if p_user_id is null then
    return false;
  end if;

  select p.verification_status into id_status
  from public.profiles p
  where p.id = p_user_id;

  if id_status is distinct from 'verified'::public.verification_status then
    return false;
  end if;

  foreach item_type in array array['driving_license', 'vehicle', 'insurance']::public.driver_verification_type[] loop
    select exists (
      select 1
      from public.driver_verifications dv
      where dv.user_id = p_user_id
        and dv.verification_type = item_type
        and dv.status = 'verified'::public.verification_status
        and (dv.expires_at is null or dv.expires_at > timezone('utc', now()))
    ) into item_ok;

    if not item_ok then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

comment on function public.driver_verification_complete(uuid) is
  'True when the user has a verified identity and verified, non-expired driving license, vehicle, and insurance. Background checks are legacy and are not required.';

revoke all on function public.driver_verification_complete(uuid) from public;
grant execute on function public.driver_verification_complete(uuid) to authenticated;