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
      'driver@rideloop.local',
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
      'rider@rideloop.local',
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
      'both@rideloop.local',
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
      format('{"sub":"%s","email":"driver@rideloop.local"}', driver_id)::jsonb,
      'email',
      driver_id::text,
      timezone('utc', now()),
      timezone('utc', now()),
      timezone('utc', now())
    ),
    (
      rider_id,
      rider_id,
      format('{"sub":"%s","email":"rider@rideloop.local"}', rider_id)::jsonb,
      'email',
      rider_id::text,
      timezone('utc', now()),
      timezone('utc', now()),
      timezone('utc', now())
    ),
    (
      both_id,
      both_id,
      format('{"sub":"%s","email":"both@rideloop.local"}', both_id)::jsonb,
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
    email = 'driver@rideloop.local',
    phone = '+15550001111',
    role_hint = 'driver',
    verification_status = 'verified',
    account_status = 'active',
    pilot_cohort = 'local-demo'
  where id = driver_id;

  update public.profiles
  set
    full_name = 'Riley Rider',
    email = 'rider@rideloop.local',
    phone = '+15550002222',
    role_hint = 'rider',
    verification_status = 'pending',
    account_status = 'active',
    pilot_cohort = 'local-demo'
  where id = rider_id;

  update public.profiles
  set
    full_name = 'Alex Both',
    email = 'both@rideloop.local',
    phone = '+15550003333',
    role_hint = 'both',
    verification_status = 'verified',
    account_status = 'active',
    pilot_cohort = 'local-demo'
  where id = both_id;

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

  -- Completed ride path: create as active → accept request → mark completed → rate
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
    timezone('utc', now()) - interval '2 days',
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
  set status = 'completed'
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
