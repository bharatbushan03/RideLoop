create or replace function public.admin_create_organization(
  p_name text,
  p_transport_hub text,
  p_transport_hub_lat double precision,
  p_transport_hub_lng double precision
)
returns public.organizations
language plpgsql
security definer
set search_path = public
as $$
declare
  created public.organizations;
begin
  if not public.is_admin() then
    raise exception 'Only admins can create organizations' using errcode = '42501';
  end if;
  if nullif(trim(p_name), '') is null or nullif(trim(p_transport_hub), '') is null then
    raise exception 'Organization name and transport hub are required' using errcode = '22023';
  end if;
  if p_transport_hub_lat not between -90 and 90
    or p_transport_hub_lng not between -180 and 180 then
    raise exception 'Transport hub coordinates are invalid' using errcode = '22023';
  end if;

  insert into public.organizations (
    name, transport_hub, transport_hub_lat, transport_hub_lng, config
  )
  values (
    trim(p_name), trim(p_transport_hub), p_transport_hub_lat, p_transport_hub_lng,
    jsonb_build_object('location', trim(p_transport_hub))
  )
  returning * into created;

  return created;
end;
$$;

revoke all on function public.admin_create_organization(text, text, double precision, double precision) from public;
grant execute on function public.admin_create_organization(text, text, double precision, double precision) to authenticated;
