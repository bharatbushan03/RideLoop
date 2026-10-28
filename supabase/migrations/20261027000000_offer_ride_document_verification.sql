-- Offer-a-ride document verification.
--
-- A member may find and request rides without submitting driver documents.
-- Publishing an active ride is reserved for members whose vehicle details/RC
-- and insurance documents have both been reviewed and approved by an admin.
-- Identity verification, driving licences, and background checks are not part
-- of the offer-a-ride requirement.

begin;

-- The requirement is a product rule, not an admin-toggleable feature flag.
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
  'Always true: publishing an active ride requires approved vehicle/RC and insurance documents. '
  'The legacy REQUIRE_DRIVER_VERIFICATION pilot flag cannot disable this safety gate.';

-- Only vehicle details/RC and insurance are required to publish.
create or replace function public.driver_verification_complete(p_user_id uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  item_type public.driver_verification_type;
begin
  if p_user_id is null then
    return false;
  end if;

  foreach item_type in array array['vehicle', 'insurance']::public.driver_verification_type[] loop
    if not exists (
      select 1
      from public.driver_verifications dv
      where dv.user_id = p_user_id
        and dv.verification_type = item_type
        and dv.status = 'verified'::public.verification_status
        and (dv.expires_at is null or dv.expires_at > timezone('utc', now()))
    ) then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

comment on function public.driver_verification_complete(uuid) is
  'True when the user has admin-approved, non-expired vehicle/RC and insurance documents. '
  'Identity, driving licence, and background checks are intentionally not required.';

-- Do not allow clients to update verification rows directly. Submission goes
-- through the validating RPC below; review is performed by the admin RPC.
drop policy if exists driver_verifications_update_own_document on public.driver_verifications;
revoke update on public.driver_verifications from authenticated;
revoke all on function public.update_driver_verification_document(
  public.driver_verification_type,
  text
) from authenticated;

-- The mobile app may submit only the two document categories used by the
-- publish gate, and every submission must include a document and its details.
create or replace function public.submit_driver_verification(
  p_verification_type public.driver_verification_type,
  p_document_url text default null,
  p_document_url_back text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_notes text default null
)
returns public.driver_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.driver_verifications%rowtype;
  v_acct public.account_status;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_verification_type not in ('vehicle', 'insurance') then
    raise exception 'Only vehicle/RC and insurance documents can be submitted for offering rides'
      using errcode = 'check_violation';
  end if;

  if nullif(trim(coalesce(p_document_url, '')), '') is null
     or position('http' in p_document_url) = 0 then
    raise exception 'A valid document URL is required' using errcode = 'check_violation';
  end if;

  if p_metadata is null or jsonb_typeof(p_metadata) <> 'object' then
    raise exception 'Document details must be a JSON object' using errcode = 'check_violation';
  end if;

  if p_verification_type = 'vehicle'
     and (
       nullif(trim(coalesce(p_metadata ->> 'make', '')), '') is null
       or nullif(trim(coalesce(p_metadata ->> 'model', '')), '') is null
       or nullif(trim(coalesce(p_metadata ->> 'plateNumber', '')), '') is null
     ) then
    raise exception 'Vehicle name, model, and registration number are required'
      using errcode = 'check_violation';
  end if;

  if p_verification_type = 'insurance'
     and (
       nullif(trim(coalesce(p_metadata ->> 'provider', '')), '') is null
       or nullif(trim(coalesce(p_metadata ->> 'policyNumber', '')), '') is null
     ) then
    raise exception 'Insurance provider and policy number are required'
      using errcode = 'check_violation';
  end if;

  select account_status into v_acct
  from public.profiles
  where id = auth.uid();

  if v_acct is distinct from 'active' then
    raise exception 'Only active accounts can submit offer-a-ride documents' using errcode = '42501';
  end if;

  insert into public.driver_verifications (
    user_id,
    verification_type,
    status,
    provider,
    provider_session_id,
    is_dev_mock,
    document_url,
    document_url_back,
    metadata,
    notes,
    verified_at,
    expires_at,
    reviewed_by,
    updated_at
  )
  values (
    auth.uid(),
    p_verification_type,
    'pending'::public.verification_status,
    'manual'::public.verification_provider,
    'submission-' || gen_random_uuid()::text,
    false,
    nullif(trim(p_document_url), ''),
    nullif(trim(p_document_url_back), ''),
    p_metadata,
    nullif(trim(coalesce(p_notes, '')), ''),
    null,
    null,
    null,
    timezone('utc', now())
  )
  on conflict (user_id, verification_type) do update
  set
    status = 'pending'::public.verification_status,
    provider = 'manual'::public.verification_provider,
    provider_session_id = 'submission-' || gen_random_uuid()::text,
    is_dev_mock = false,
    document_url = excluded.document_url,
    document_url_back = excluded.document_url_back,
    metadata = excluded.metadata,
    notes = excluded.notes,
    verified_at = null,
    expires_at = null,
    reviewed_by = null,
    updated_at = timezone('utc', now())
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.submit_driver_verification(public.driver_verification_type, text, text, jsonb, text) is
  'Submits vehicle/RC or insurance documents for admin review. Identity and driving licence checks are not required.';

-- Return only the active offer-a-ride document categories to the member.
drop function if exists public.get_driver_verification_items();

create function public.get_driver_verification_items()
returns table (
  verification_type public.driver_verification_type,
  status public.verification_status,
  provider public.verification_provider,
  provider_session_id text,
  is_dev_mock boolean,
  document_url text,
  document_url_back text,
  metadata jsonb,
  notes text,
  verified_at timestamptz,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  return query
  select
    dv.verification_type,
    dv.status,
    dv.provider,
    dv.provider_session_id,
    dv.is_dev_mock,
    dv.document_url,
    dv.document_url_back,
    dv.metadata,
    dv.notes,
    dv.verified_at,
    dv.expires_at
  from public.driver_verifications dv
  where dv.user_id = auth.uid()
    and dv.verification_type in ('vehicle', 'insurance')
  order by dv.verification_type;
end;
$$;

comment on function public.get_driver_verification_items() is
  'Returns the current user vehicle/RC and insurance submissions. Identity and driving licence rows are not part of this flow.';

revoke all on function public.get_driver_verification_items() from public;
grant execute on function public.get_driver_verification_items() to authenticated;

-- Admins review a submission that already exists. They cannot create an
-- approved row without a document uploaded by the member.
create or replace function public.admin_set_driver_verification(
  p_user_id uuid,
  p_verification_type public.driver_verification_type,
  p_status public.verification_status,
  p_notes text default null,
  p_expires_at timestamptz default null
)
returns public.driver_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.driver_verifications%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id is null or p_verification_type not in ('vehicle', 'insurance') then
    raise exception 'A valid user and offer-a-ride document type are required'
      using errcode = 'check_violation';
  end if;

  if p_status not in ('pending', 'verified', 'rejected', 'expired') then
    raise exception 'Invalid review status' using errcode = 'check_violation';
  end if;

  select * into v_row
  from public.driver_verifications
  where user_id = p_user_id
    and verification_type = p_verification_type
  for update;

  if v_row.id is null then
    raise exception 'No submitted document was found for this user' using errcode = 'P0002';
  end if;

  if p_status = 'verified' and nullif(trim(coalesce(v_row.document_url, '')), '') is null then
    raise exception 'An uploaded document is required before approval' using errcode = 'check_violation';
  end if;

  update public.driver_verifications
  set
    status = p_status,
    is_dev_mock = false,
    notes = nullif(trim(coalesce(p_notes, '')), ''),
    verified_at = case when p_status = 'verified' then timezone('utc', now()) else null end,
    expires_at = case
      when p_status = 'verified' then coalesce(p_expires_at, timezone('utc', now()) + interval '12 months')
      else p_expires_at
    end,
    reviewed_by = auth.uid(),
    updated_at = timezone('utc', now())
  where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.admin_set_driver_verification(uuid, public.driver_verification_type, public.verification_status, text, timestamptz) is
  'Admin review for submitted vehicle/RC and insurance documents. Approval requires an uploaded document.';

-- Preserve the existing signature for deployed clients, but make every search
-- result depend on the same admin-approved document rule as publishing. The
-- p_verified_driver_only argument remains for compatibility with older clients.
create or replace function public.search_rides(
  p_start_lat double precision,
  p_start_lng double precision,
  p_end_lat double precision,
  p_end_lng double precision,
  p_start_radius_km double precision default 10,
  p_end_radius_km double precision default 10,
  p_departure_from timestamptz default timezone('utc', now()),
  p_departure_to timestamptz default null,
  p_verified_driver_only boolean default true,
  p_sort text default 'departure',
  p_direction public.ride_direction default null,
  p_organization_filter boolean default true
)
returns table (
  id uuid,
  driver_id uuid,
  organization_id uuid,
  start_lat double precision,
  start_lng double precision,
  start_label text,
  end_lat double precision,
  end_lng double precision,
  end_label text,
  departure_time timestamptz,
  seats_available integer,
  price_per_km numeric,
  is_free boolean,
  status public.ride_status,
  direction public.ride_direction,
  created_at timestamptz,
  updated_at timestamptz,
  match_start_km double precision,
  match_end_km double precision,
  match_score double precision,
  cost_per_km numeric,
  estimated_revenue numeric,
  vehicle_make text,
  vehicle_model text,
  vehicle_plate text,
  avg_distance_km numeric,
  efficiency_score numeric,
  distance_routing_method text,
  duration_seconds integer,
  rating_multiplier numeric
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_sort text;
begin
  v_sort := lower(trim(p_sort));
  if v_sort not in ('departure', 'route', 'price', 'rating') then
    v_sort := 'departure';
  end if;

  return query
  with candidates as (
    select
      r.*,
      public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng) as start_distance,
      public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng) as end_distance
    from public.rides r
    left join public.public_profiles pp on pp.id = r.driver_id
    where r.status = 'active'
      and r.seats_available >= 1
      and r.departure_time >= p_departure_from
      and (p_departure_to is null or r.departure_time <= p_departure_to)
      and (p_direction is null or r.direction = p_direction)
      and (
        not p_organization_filter
        or r.organization_id = (
          select p.organization_id from public.profiles p where p.id = auth.uid()
        )
      )
      and public.distance_km(r.start_lat, r.start_lng, p_start_lat, p_start_lng) <= p_start_radius_km
      and public.distance_km(r.end_lat, r.end_lng, p_end_lat, p_end_lng) <= p_end_radius_km
      and public.driver_verification_complete(r.driver_id)
      and (auth.uid() is null or not public.is_blocked(auth.uid(), r.driver_id))
  ),
  scored as (
    select
      c.*,
      (
        (c.start_distance / nullif(p_start_radius_km, 0))
        + (c.end_distance / nullif(p_end_radius_km, 0))
      ) / 2.0 as route_score
    from candidates c
  )
  select
    s.id,
    s.driver_id,
    s.organization_id,
    s.start_lat,
    s.start_lng,
    s.start_label,
    s.end_lat,
    s.end_lng,
    s.end_label,
    s.departure_time,
    s.seats_available,
    s.price_per_km,
    s.is_free,
    s.status,
    s.direction,
    s.created_at,
    s.updated_at,
    s.start_distance,
    s.end_distance,
    s.route_score,
    s.cost_per_km,
    s.estimated_revenue,
    s.vehicle_make,
    s.vehicle_model,
    s.vehicle_plate,
    s.avg_distance_km,
    s.efficiency_score,
    s.distance_routing_method,
    s.duration_seconds,
    s.rating_multiplier
  from scored s
  left join public.public_profiles pp on pp.id = s.driver_id
  order by
    case when v_sort = 'rating' then pp.rating_avg end desc nulls last,
    case
      when v_sort = 'route' then s.route_score
      when v_sort = 'price' then case
        when s.is_free then 0.0
        else coalesce(s.price_per_km, 0)::double precision
      end
      else extract(epoch from s.departure_time)
    end asc nulls last,
    s.departure_time asc,
    s.id asc
  limit 200;
end;
$$;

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
  'Searches rides from admin-approved vehicle/RC and insurance drivers. Rider verification is never required; the legacy p_verified_driver_only argument is retained for compatibility.';

-- Admin dashboard queue: only the document categories used for offering rides
-- are returned, with the uploaded files and structured details visible to the
-- reviewer.
drop function if exists public.admin_list_driver_verifications();

create function public.admin_list_driver_verifications()
returns table (
  user_id uuid,
  full_name text,
  email text,
  verification_type public.driver_verification_type,
  status public.verification_status,
  is_dev_mock boolean,
  document_url text,
  document_url_back text,
  metadata jsonb,
  notes text,
  verified_at timestamptz,
  expires_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select
    dv.user_id,
    p.full_name,
    p.email,
    dv.verification_type,
    dv.status,
    dv.is_dev_mock,
    dv.document_url,
    dv.document_url_back,
    dv.metadata,
    dv.notes,
    dv.verified_at,
    dv.expires_at,
    dv.updated_at
  from public.driver_verifications dv
  join public.profiles p on p.id = dv.user_id
  where dv.verification_type in ('vehicle', 'insurance')
  order by
    case when dv.status = 'pending' then 0 else 1 end,
    dv.updated_at desc;
end;
$$;

comment on function public.admin_list_driver_verifications() is
  'Admin queue for vehicle/RC and insurance submissions, including documents and metadata for review.';

revoke all on function public.admin_list_driver_verifications() from public;
grant execute on function public.admin_list_driver_verifications() to authenticated;

notify pgrst, 'reload schema';
commit;
