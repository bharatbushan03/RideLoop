-- When an admin rejects a vehicle RC, that vehicle must show as rejected and
-- cannot be used to publish a ride. Other approved vehicles stay usable.

create or replace function public.sync_driver_vehicle_registry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plate text := upper(trim(coalesce(new.metadata ->> 'plateNumber', '')));
  v_plate_key text := upper(regexp_replace(v_plate, '[^A-Za-z0-9]', '', 'g'));
  v_category text := coalesce(new.metadata ->> 'category', '4_wheeler');
begin
  if new.verification_type is distinct from 'vehicle' or v_plate_key = '' then
    return new;
  end if;

  if v_category not in ('2_wheeler', '4_wheeler') then
    v_category := '4_wheeler';
  end if;

  -- Lets the review-status guard below accept this write.
  perform set_config('greencommute.vehicle_review', 'on', true);

  update public.user_vehicles
  set
    verification_status = new.status,
    verified_at = case
      when new.status = 'verified' then coalesce(new.verified_at, timezone('utc', now()))
      else null
    end,
    document_url = coalesce(new.document_url, document_url),
    document_url_back = coalesce(new.document_url_back, document_url_back),
    make = coalesce(nullif(trim(new.metadata ->> 'make'), ''), make),
    model = coalesce(nullif(trim(new.metadata ->> 'model'), ''), model),
    year = coalesce(new.metadata ->> 'year', year),
    color = coalesce(new.metadata ->> 'color', color),
    category = v_category,
    updated_at = timezone('utc', now())
  where user_id = new.user_id
    and (
      upper(regexp_replace(plate_number, '[^A-Za-z0-9]', '', 'g')) = v_plate_key
      or (
        nullif(trim(coalesce(new.document_url, '')), '') is not null
        and document_url = new.document_url
      )
    );

  if not found then
    insert into public.user_vehicles (
      user_id, make, model, year, color, category, plate_number, verification_status,
      document_url, document_url_back, verified_at
    )
    values (
      new.user_id,
      coalesce(nullif(trim(new.metadata ->> 'make'), ''), 'Unknown'),
      coalesce(nullif(trim(new.metadata ->> 'model'), ''), 'Vehicle'),
      new.metadata ->> 'year',
      new.metadata ->> 'color',
      v_category,
      v_plate,
      new.status,
      new.document_url,
      new.document_url_back,
      case when new.status = 'verified' then coalesce(new.verified_at, timezone('utc', now())) else null end
    );
  end if;

  return new;
end;
$$;

-- Members can edit vehicle details, but only an admin review can change
-- whether the RC is approved.
create or replace function public.protect_user_vehicle_review_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('greencommute.vehicle_review', true) = 'on' then
    return new;
  end if;

  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.verification_status := 'pending';
      new.verified_at := null;
    else
      new.verification_status := old.verification_status;
      new.verified_at := old.verified_at;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists user_vehicles_protect_review_status on public.user_vehicles;
create trigger user_vehicles_protect_review_status
  before insert or update on public.user_vehicles
  for each row
  execute function public.protect_user_vehicle_review_status();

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

  if not exists (
    select 1
    from public.driver_verifications dv
    where dv.user_id = p_user_id
      and dv.verification_type = 'insurance'
      and dv.status = 'verified'::public.verification_status
      and (dv.expires_at is null or dv.expires_at > timezone('utc', now()))
  ) then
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
  'True when insurance is approved and this plate belongs to a verified vehicle. Rejected RC vehicles are not eligible.';

revoke all on function public.can_offer_with_vehicle(uuid, text) from public;
grant execute on function public.can_offer_with_vehicle(uuid, text) to authenticated;

create or replace function public.validate_ride_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from 'active' then
    return new;
  end if;

  if tg_op = 'INSERT'
     and not public.is_user_pilot_allowed(new.driver_id) then
    raise exception 'Only approved pilot participants can publish rides'
      using errcode = '42501';
  end if;

  if tg_op = 'INSERT' and public.driver_verification_required() then
    if nullif(trim(coalesce(new.vehicle_plate, '')), '') is not null then
      if not public.can_offer_with_vehicle(new.driver_id, new.vehicle_plate) then
        raise exception 'A rejected or unapproved vehicle is not allowed for offering a ride'
          using errcode = '42501';
      end if;
    elsif not public.driver_verification_complete(new.driver_id) then
      raise exception 'Driver verification is required before publishing rides'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.seats_available < 1 then
    raise exception 'Seats available must be at least 1' using errcode = 'check_violation';
  end if;

  if new.departure_time <= timezone('utc', now()) then
    raise exception 'Departure time must be in the future' using errcode = 'check_violation';
  end if;

  if new.is_free and new.price_per_km is not null then
    raise exception 'Free rides cannot carry a price per km' using errcode = 'check_violation';
  end if;

  if not new.is_free and new.price_per_km is not null and new.price_per_km < 0 then
    raise exception 'Price per km cannot be negative' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

comment on function public.validate_ride_publish() is
  'Rejects invalid active rides, including rides that use a vehicle whose RC is rejected or not approved.';

-- Catch vehicles whose RC was already reviewed but whose registry row did not match the plate.
select set_config('greencommute.vehicle_review', 'on', true);

update public.user_vehicles uv
set
  verification_status = dv.status,
  verified_at = case
    when dv.status = 'verified' then coalesce(dv.verified_at, uv.verified_at, timezone('utc', now()))
    else null
  end,
  updated_at = timezone('utc', now())
from public.driver_verifications dv
where dv.verification_type = 'vehicle'
  and dv.user_id = uv.user_id
  and (
    upper(regexp_replace(uv.plate_number, '[^A-Za-z0-9]', '', 'g'))
      = upper(regexp_replace(coalesce(dv.metadata ->> 'plateNumber', ''), '[^A-Za-z0-9]', '', 'g'))
    or (
      nullif(trim(coalesce(dv.document_url, '')), '') is not null
      and uv.document_url = dv.document_url
    )
  )
  and uv.verification_status is distinct from dv.status;

notify pgrst, 'reload schema';
