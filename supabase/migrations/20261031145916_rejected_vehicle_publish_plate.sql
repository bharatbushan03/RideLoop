-- A ride that names a vehicle plate can only be published when that vehicle's
-- RC is approved. Rides that do not name a plate keep the previous document check.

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
  'Rejects invalid active rides, including rides that name a vehicle whose RC is rejected or not approved.';
