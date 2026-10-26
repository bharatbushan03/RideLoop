-- Local development seed data ONLY.
-- Applied by `supabase db reset` when [db.seed] is enabled in config.toml.
-- Do NOT run against production.

create extension if not exists "pgcrypto";

do $$
declare
  driver_id uuid := '11111111-1111-1111-1111-111111111111';
  rider_id uuid := '22222222-2222-2222-2222-222222222222';
  both_id uuid := '33333333-3333-3333-3333-333333333333';
  ride_active_id uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  ride_completed_id uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  request_pending_id uuid := 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  request_accepted_id uuid := 'dddddddd-dddd-dddd-dddd-dddddddddddd';
begin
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
  values
    (
      '00000000-0000-0000-0000-000000000000',
      driver_id,
      'authenticated',
      'authenticated',
      'driver@greencommute.local',
      crypt('password123', gen_salt('bf')),
      timezone('utc', now()),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Dana Driver","account_status":"active"}'::jsonb,
      timezone('utc', now()),
      timezone('utc', now()),
      '',
      '',
      '',
      ''
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      rider_id,
      'authenticated',
      'authenticated',
      'rider@greencommute.local',
      crypt('password123', gen_salt('bf')),
      timezone('utc', now()),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Riley Rider","account_status":"active"}'::jsonb,
      timezone('utc', now()),
      timezone('utc', now()),
      '',
      '',
      '',
      ''
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      both_id,
      'authenticated',
      'authenticated',
      'both@greencommute.local',
      crypt('password123', gen_salt('bf')),
      timezone('utc', now()),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Alex Both","account_status":"active"}'::jsonb,
      timezone('utc', now()),
      timezone('utc', now()),
      '',
      '',
      '',
      ''
    )
  on conflict (id) do nothing;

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
  values
    (
      driver_id,
      driver_id,
      format('{"sub":"%s","email":"driver@greencommute.local"}', driver_id)::jsonb,
      'email',
      driver_id::text,
      timezone('utc', now()),
      timezone('utc', now()),
      timezone('utc', now())
    ),
    (
      rider_id,
      rider_id,
      format('{"sub":"%s","email":"rider@greencommute.local"}', rider_id)::jsonb,
      'email',
      rider_id::text,
      timezone('utc', now()),
      timezone('utc', now()),
      timezone('utc', now())
    ),
    (
      both_id,
      both_id,
      format('{"sub":"%s","email":"both@greencommute.local"}', both_id)::jsonb,
      'email',
      both_id::text,
      timezone('utc', now()),
      timezone('utc', now()),
      timezone('utc', now())
    )
  on conflict do nothing;

  update public.profiles
  set
    full_name = 'Dana Driver',
    email = 'driver@greencommute.local',
    role_hint = 'driver',
    verification_status = 'verified',
    account_status = 'active',
    pilot_cohort = 'local-demo',
    vehicle_make = 'Toyota',
    vehicle_model = 'Prius',
    vehicle_color = 'Silver',
    vehicle_plate = '6RLP241'
  where id = driver_id;

  update public.profiles
  set
    full_name = 'Riley Rider',
    email = 'rider@greencommute.local',
    role_hint = 'rider',
    verification_status = 'pending',
    account_status = 'active',
    pilot_cohort = 'local-demo'
  where id = rider_id;

  update public.profiles
  set
    full_name = 'Alex Both',
    email = 'both@greencommute.local',
    role_hint = 'both',
    verification_status = 'verified',
    account_status = 'active',
    pilot_cohort = 'local-demo'
  where id = both_id;

  -- Pilot config: driver verification required to publish (fail-closed default)
  insert into public.pilot_config (key, value)
  values
    ('REQUIRE_DRIVER_VERIFICATION', 'true'::jsonb),
    ('DEV_MOCK_VERIFICATION_ENABLED', 'true'::jsonb)
  on conflict (key) do nothing;

  -- Driver verification seed: Dana fully verified (dev mock), Riley license pending (dev mock).
  -- Seeded BEFORE the ride inserts below so the publish gate accepts Dana's rides.
  -- Note: is_dev_mock=true marks these as DEVELOPMENT ONLY records.
  insert into public.driver_verifications (
    user_id, verification_type, status, provider, is_dev_mock, notes,
    verified_at, expires_at, reviewed_by
  )
  values
    (driver_id, 'driving_license', 'verified', 'manual', true,
     'DEVELOPMENT ONLY — seed mock record.', timezone('utc', now()),
     timezone('utc', now()) + interval '30 days', driver_id),
    (driver_id, 'vehicle', 'verified', 'manual', true,
     'DEVELOPMENT ONLY — seed mock record.', timezone('utc', now()),
     timezone('utc', now()) + interval '30 days', driver_id),
    (driver_id, 'insurance', 'verified', 'manual', true,
     'DEVELOPMENT ONLY — seed mock record.', timezone('utc', now()),
     timezone('utc', now()) + interval '30 days', driver_id),
    (driver_id, 'background_check', 'verified', 'manual', true,
     'DEVELOPMENT ONLY — seed mock record.', timezone('utc', now()),
     timezone('utc', now()) + interval '30 days', driver_id),
    (rider_id, 'driving_license', 'pending', 'manual', true,
     'DEVELOPMENT ONLY — seed mock record.', null, null, null)
  on conflict (user_id, verification_type) do nothing;

  -- Active ride with a pending request
  insert into public.rides (
    id, driver_id,
    start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    ride_active_id,
    driver_id,
    37.7749, -122.4194, 'Mission District, SF',
    37.4419, -122.1430, 'Palo Alto Transit Center',
    timezone('utc', now()) + interval '1 day',
    3,
    0.45,
    false,
    'active'
  )
  on conflict (id) do nothing;

  insert into public.ride_requests (id, ride_id, rider_id, status)
  values (request_pending_id, ride_active_id, rider_id, 'pending')
  on conflict (id) do nothing;

  -- Completed ride path: create as active (future departure) → accept request → complete
  -- (backdating departure is only allowed once the ride leaves the 'active' state)
  insert into public.rides (
    id, driver_id,
    start_lat, start_lng, start_label,
    end_lat, end_lng, end_label,
    departure_time, seats_available, price_per_km, is_free, status
  )
  values (
    ride_completed_id,
    driver_id,
    37.7849, -122.4094, 'Financial District, SF',
    37.5485, -121.9886, 'Fremont BART',
    timezone('utc', now()) + interval '1 day',
    2,
    null,
    true,
    'active'
  )
  on conflict (id) do nothing;

  insert into public.ride_requests (id, ride_id, rider_id, status)
  values (request_accepted_id, ride_completed_id, rider_id, 'pending')
  on conflict (id) do nothing;

  update public.ride_requests
  set status = 'accepted'
  where id = request_accepted_id;

  update public.rides
  set status = 'completed', departure_time = timezone('utc', now()) - interval '2 days'
  where id = ride_completed_id;

  insert into public.ratings (ride_id, rater_id, ratee_id, score, comment)
  values
    (
      ride_completed_id,
      rider_id,
      driver_id,
      5,
      'Smooth corridor carpool — on time and clear meetup.'
    ),
    (
      ride_completed_id,
      driver_id,
      rider_id,
      4,
      'Ready at the pin and easy communication.'
    )
  on conflict (ride_id, rater_id) do nothing;

  -- Pilot admin: Dana Driver can manually review verifications
  insert into public.pilot_admins (user_id)
  values (driver_id)
  on conflict (user_id) do nothing;

  -- RBAC roles: Dana is admin, Alex is moderator, Riley stays a plain user
  insert into public.user_roles (user_id, role)
  values
    (driver_id, 'admin'),
    (both_id, 'moderator')
  on conflict (user_id) do nothing;

  -- Safety Center seed data: Riley's emergency contact (masked phone for pilot testing)
  insert into public.emergency_contacts (id, user_id, full_name, phone, relationship)
  values (
    '99999999-9999-9999-9999-999999999999',
    rider_id,
    'Dana Driver',
    '••••1111',  -- masked phone for dev testing only
    'Spouse'
  )
  on conflict (id) do nothing;

  -- Sample pending verification for admin queue testing
  insert into public.identity_verifications (
    user_id, provider, status, provider_session_id, expires_at
  )
  values (
    rider_id,
    'manual',
    'pending',
    'seed-pending-rider-001',
    timezone('utc', now()) + interval '30 days'
  )
  on conflict (provider, provider_session_id) do nothing;

  update public.profiles
  set verification_status = 'pending'
  where id = rider_id;
end
$$;
