-- Local development dummy data for the leaderboard.
-- Run against a reset/local Supabase database with `supabase db reset` or execute in SQL Editor.
-- This creates a real auth user, profile, rides, and ride requests.

create extension if not exists "pgcrypto";

do $$
declare
  dummy_user_id uuid := '44444444-4444-4444-4444-444444444444';
  dummy_rater_a_id uuid := '55555555-5555-5555-5555-555555555555';
  dummy_rater_b_id uuid := '66666666-6666-6666-6666-666666666666';
  dummy_org_id uuid;
  completed_ride_ids uuid[] := array[
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeef',
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1',
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2'
  ];
begin
  select id
  into dummy_org_id
  from public.organizations
  where name = 'MIET College'
  order by created_at
  limit 1;

  if dummy_org_id is null then
    insert into public.organizations (
      name,
      status,
      transport_hub,
      transport_hub_lat,
      transport_hub_lng,
      config
    )
    values (
      'MIET College',
      'active',
      'MIET College',
      32.7273,
      74.8570,
      '{"transport_mode":"carpool","max_seats_per_ride":4,"pricing_model":"per_km"}'::jsonb
    )
    returning id into dummy_org_id;
  end if;

  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  )
  values (
    '00000000-0000-0000-0000-000000000000',
    dummy_user_id,
    'authenticated',
    'authenticated',
    'bharatlashotra@gmail.com',
    crypt('password123', gen_salt('bf')),
    timezone('utc', now()),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Bharat Lashotra","account_status":"active"}'::jsonb,
    timezone('utc', now()),
    timezone('utc', now()),
    '',
    '',
    '',
    ''
  )
  on conflict (id) do update
  set
    email = excluded.email,
    email_confirmed_at = coalesce(auth.users.email_confirmed_at, excluded.email_confirmed_at),
    raw_user_meta_data = excluded.raw_user_meta_data,
    updated_at = timezone('utc', now());

  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  )
  select
    '00000000-0000-0000-0000-000000000000',
    rater.id,
    'authenticated',
    'authenticated',
    rater.email,
    crypt('password123', gen_salt('bf')),
    timezone('utc', now()),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'full_name',
      rater.full_name,
      'account_status',
      'active'
    ),
    timezone('utc', now()),
    timezone('utc', now()),
    '',
    '',
    '',
    ''
  from (
    values
      ('55555555-5555-5555-5555-555555555555'::uuid, 'Dummy Rider A', 'dummy.rider.a@greencommute.local'),
      ('66666666-6666-6666-6666-666666666666'::uuid, 'Dummy Rider B', 'dummy.rider.b@greencommute.local')
  ) as rater(id, full_name, email)
  on conflict (id) do update
  set
    email = excluded.email,
    email_confirmed_at = coalesce(auth.users.email_confirmed_at, excluded.email_confirmed_at),
    raw_user_meta_data = excluded.raw_user_meta_data,
    updated_at = timezone('utc', now());

  insert into auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  )
  values (
    dummy_user_id,
    dummy_user_id,
    format('{"sub":"%s","email":"bharatlashotra@gmail.com"}', dummy_user_id)::jsonb,
    'email',
    dummy_user_id::text,
    timezone('utc', now()),
    timezone('utc', now()),
    timezone('utc', now())
  )
  on conflict do nothing;

  insert into auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  )
  select
    rater.id,
    rater.id,
    jsonb_build_object('sub', rater.id::text, 'email', rater.email),
    'email',
    rater.id::text,
    timezone('utc', now()),
    timezone('utc', now()),
    timezone('utc', now())
  from (
    values
      ('55555555-5555-5555-5555-555555555555'::uuid, 'dummy.rider.a@greencommute.local'),
      ('66666666-6666-6666-6666-666666666666'::uuid, 'dummy.rider.b@greencommute.local')
  ) as rater(id, email)
  on conflict do nothing;

  update public.profiles
  set
    full_name = 'Dummy Rider A',
    email = 'dummy.rider.a@greencommute.local',
    avatar_url = 'https://plus.unsplash.com/premium_photo-1682430700877-d85b273bc253?auto=format&fit=crop&w=256&q=80',
    organization_id = dummy_org_id,
    role_hint = 'rider',
    verification_status = 'verified',
    account_status = 'active',
    pilot_cohort = 'local-demo'
  where id = dummy_rater_a_id;

  update public.profiles
  set
    full_name = 'Dummy Rider B',
    email = 'dummy.rider.b@greencommute.local',
    avatar_url = 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
    organization_id = dummy_org_id,
    role_hint = 'rider',
    verification_status = 'verified',
    account_status = 'active',
    pilot_cohort = 'local-demo'
  where id = dummy_rater_b_id;

  update public.profiles
  set
    full_name = 'Bharat Lashotra',
    phone = '+91-9000000444',
    email = 'bharatlashotra@gmail.com',
    avatar_url = 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
    organization_id = dummy_org_id,
    role_hint = 'both',
    verification_status = 'verified',
    account_status = 'active',
    pilot_cohort = 'local-demo',
    vehicle_make = null,
    vehicle_model = null,
    vehicle_color = null,
    vehicle_plate = case
      when upper(btrim(vehicle_plate)) = 'DEMO-4444' then null
      else vehicle_plate
    end
  where id = dummy_user_id;

  insert into public.pilot_config (key, value)
  values
    ('REQUIRE_DRIVER_VERIFICATION', 'true'::jsonb),
    ('DEV_MOCK_VERIFICATION_ENABLED', 'true'::jsonb)
  on conflict (key) do update
  set value = excluded.value;

  delete from public.driver_verifications
  where user_id = dummy_user_id
    and verification_type = 'vehicle'
    and is_dev_mock;

  insert into public.driver_verifications (
    user_id,
    verification_type,
    status,
    provider,
    is_dev_mock,
    document_url,
    metadata,
    notes,
    verified_at,
    expires_at,
    reviewed_by
  )
  values
    (
      dummy_user_id,
      'insurance',
      'verified',
      'manual',
      true,
      'https://example.invalid/seed/dummy-driver-insurance.jpg',
      '{"provider":"Demo Insurance","policyNumber":"DUMMY-POLICY-4444","expiryDate":"2030-12-31"}'::jsonb,
      'DEVELOPMENT ONLY - dummy seed record.',
      timezone('utc', now()),
      timezone('utc', now()) + interval '30 days',
      dummy_user_id
    )
  on conflict (user_id, verification_type) do update
  set
    status = 'verified',
    is_dev_mock = true,
    document_url = excluded.document_url,
    metadata = excluded.metadata,
    notes = excluded.notes,
    verified_at = excluded.verified_at,
    expires_at = excluded.expires_at,
    reviewed_by = dummy_user_id;

  insert into public.rides (
    id,
    driver_id,
    organization_id,
    start_lat,
    start_lng,
    start_label,
    end_lat,
    end_lng,
    end_label,
    departure_time,
    seats_available,
    price_per_km,
    is_free,
    status,
    vehicle_category,
    estimated_distance_km,
    estimated_detour_km
  )
  values
    (
      completed_ride_ids[1], dummy_user_id, dummy_org_id,
      32.7273, 74.8570, 'MIET College',
      32.7087, 74.8790, 'Bus Stand',
      timezone('utc', now()) + interval '5 days',
      2, 4.50, false, 'active', 'car', 12.4, 1.1
    ),
    (
      completed_ride_ids[2], dummy_user_id, dummy_org_id,
      32.7273, 74.8570, 'MIET College',
      32.7350, 74.8650, 'City Center',
      timezone('utc', now()) + interval '4 days',
      2, null, true, 'active', 'car', 8.8, 0.8
    ),
    (
      completed_ride_ids[3], dummy_user_id, dummy_org_id,
      32.7273, 74.8570, 'MIET College',
      32.6936, 74.8331, 'Jammu Railway Station',
      timezone('utc', now()) + interval '3 days',
      1, 5.00, false, 'active', 'car', 15.2, 1.4
    ),
    (
      completed_ride_ids[4], dummy_user_id, dummy_org_id,
      32.7273, 74.8570, 'MIET College',
      32.7646, 74.9144, 'NH Crossing',
      timezone('utc', now()) + interval '2 days',
      2, 3.75, false, 'active', 'car', 10.6, 0.9
    ),
    (
      'ffffffff-ffff-ffff-ffff-ffffffffffff', dummy_user_id, dummy_org_id,
      32.7273, 74.8570, 'MIET College',
      32.7190, 74.8480, 'Sector 7',
      timezone('utc', now()) + interval '1 day',
      3, 4.00, false, 'active', 'car', 9.5, 0.7
    )
  on conflict (id) do update
  set
    organization_id = excluded.organization_id,
    status = excluded.status,
    departure_time = excluded.departure_time,
    seats_available = excluded.seats_available,
    estimated_distance_km = excluded.estimated_distance_km,
    estimated_detour_km = excluded.estimated_detour_km;

  insert into public.ride_requests (ride_id, rider_id, status)
  values
    (completed_ride_ids[1], dummy_rater_a_id, 'accepted'),
    (completed_ride_ids[2], dummy_rater_b_id, 'accepted'),
    (completed_ride_ids[3], dummy_rater_a_id, 'accepted'),
    (completed_ride_ids[4], dummy_rater_b_id, 'accepted')
  on conflict (ride_id, rider_id)
  where status in ('pending', 'accepted')
  do update set status = 'accepted';

  update public.rides
  set
    status = 'completed',
    departure_time = case id
      when completed_ride_ids[1] then timezone('utc', now()) - interval '20 days'
      when completed_ride_ids[2] then timezone('utc', now()) - interval '16 days'
      when completed_ride_ids[3] then timezone('utc', now()) - interval '12 days'
      else timezone('utc', now()) - interval '8 days'
    end
  where id = any(completed_ride_ids);

  delete from public.ratings
  where ratee_id = dummy_user_id
    and rater_id in (dummy_rater_a_id, dummy_rater_b_id)
    and ride_id = any(completed_ride_ids);

  insert into public.point_ledger (
    user_id,
    organization_id,
    event_type,
    source_id,
    points,
    idempotency_key,
    metadata
  )
  select
    dummy_user_id,
    dummy_org_id,
    'completed_shared_ride',
    ride_id,
    10,
    format('completed_shared_ride:%s:%s', ride_id, dummy_user_id),
    jsonb_build_object('ride_id', ride_id, 'verified_completion', true)
  from unnest(completed_ride_ids) as ride_id
  on conflict (user_id, idempotency_key) do update
  set
    points = excluded.points,
    metadata = excluded.metadata;

  insert into public.user_badges (user_id, organization_id, badge_code)
  values
    (dummy_user_id, dummy_org_id, 'first_shared_ride')
  on conflict (user_id, organization_id, badge_code) do nothing;
end
$$;
