-- Offering a ride requires an approved vehicle RC only. Insurance is no longer
-- part of the publish or search gate.

create or replace function public.driver_verification_required()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select true;
$$;

comment on function public.driver_verification_required() is
  'Always true: publishing an active ride requires an approved vehicle RC. Insurance is not required.';

create or replace function public.driver_verification_complete(p_user_id uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    return false;
  end if;

  return exists (
    select 1
    from public.user_vehicles uv
    where uv.user_id = p_user_id
      and uv.verification_status = 'verified'::public.verification_status
  );
end;
$$;

comment on function public.driver_verification_complete(uuid) is
  'True when the user has at least one vehicle with an approved RC. Insurance is not required.';

create or replace function public.can_offer_with_vehicle(
  p_user_id uuid,
  p_plate text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_plate_key text := upper(regexp_replace(coalesce(p_plate, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if p_user_id is null or v_plate_key = '' then
    return false;
  end if;

  if auth.uid() is not null
     and p_user_id is distinct from auth.uid()
     and public.user_role(auth.uid()) not in ('admin'::public.app_roles, 'moderator'::public.app_roles) then
    return false;
  end if;

  return exists (
    select 1
    from public.user_vehicles uv
    where uv.user_id = p_user_id
      and upper(regexp_replace(uv.plate_number, '[^A-Za-z0-9]', '', 'g')) = v_plate_key
      and uv.verification_status = 'verified'::public.verification_status
  );
end;
$$;

comment on function public.can_offer_with_vehicle(uuid, text) is
  'True when this plate belongs to a verified vehicle. Insurance is not required. Rejected RC vehicles are not eligible.';

comment on function public.search_rides(
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  double precision,
  timestamptz,
  timestamptz,
  boolean,
  text,
  public.ride_direction,
  boolean
) is
  'Searches rides from drivers with an approved vehicle RC. Insurance and rider verification are not required.';

notify pgrst, 'reload schema';
