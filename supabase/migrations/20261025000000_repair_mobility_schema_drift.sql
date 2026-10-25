-- Repair migration for a remote migration-history/schema mismatch.
--
-- The remote project records 20261024000000 and 20261024000001 as applied,
-- but their additive objects are absent from the live public schema. Do not
-- edit an already-applied migration; restore the missing objects here with
-- idempotent DDL instead.

begin;

alter table public.rides
  add column if not exists vehicle_category text not null default 'car',
  add column if not exists estimated_distance_km numeric(10, 2),
  add column if not exists estimated_detour_km numeric(10, 2),
  add column if not exists departure_timezone text;

alter table public.rides
  drop constraint if exists rides_estimated_distance_nonnegative;
alter table public.rides
  add constraint rides_estimated_distance_nonnegative
  check (estimated_distance_km is null or estimated_distance_km >= 0);
alter table public.rides
  drop constraint if exists rides_estimated_detour_nonnegative;
alter table public.rides
  add constraint rides_estimated_detour_nonnegative
  check (estimated_detour_km is null or estimated_detour_km >= 0);

create index if not exists rides_org_vehicle_status_idx
  on public.rides (organization_id, vehicle_category, status, departure_time);

create table if not exists public.organization_mobility_config (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  timezone text not null default 'Asia/Kolkata',
  locale text not null default 'en-IN',
  distance_unit text not null default 'km' check (distance_unit in ('km', 'mi')),
  currency text not null default 'INR' check (char_length(currency) = 3),
  matching_weights jsonb not null default '{}'::jsonb,
  direction_rules jsonb not null default '{"to_miet":["to_miet"],"from_miet":["from_miet"]}'::jsonb,
  allowed_vehicle_categories jsonb not null default '["car"]'::jsonb,
  cancellation_policy jsonb not null default '{"noticeMinutes":60,"nearDepartureMinutes":30}'::jsonb,
  green_factors jsonb not null default '{}'::jsonb,
  languages jsonb not null default '["en"]'::jsonb,
  updated_at timestamptz not null default timezone('utc', now()),
  constraint organization_mobility_timezone_not_blank check (length(btrim(timezone)) > 0),
  constraint organization_mobility_locale_not_blank check (length(btrim(locale)) > 0)
);

drop trigger if exists organization_mobility_config_updated_at on public.organization_mobility_config;
create trigger organization_mobility_config_updated_at
  before update on public.organization_mobility_config
  for each row execute function public.set_updated_at();

insert into public.organization_mobility_config (organization_id)
select id from public.organizations
on conflict (organization_id) do nothing;

create table if not exists public.organization_transport_hubs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  city text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  is_primary boolean not null default false,
  service_area jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint organization_transport_hubs_name_not_blank check (length(btrim(name)) > 0)
);

create index if not exists organization_transport_hubs_org_idx
  on public.organization_transport_hubs (organization_id, is_primary desc);
create unique index if not exists organization_transport_hubs_one_primary
  on public.organization_transport_hubs (organization_id) where is_primary;
drop trigger if exists organization_transport_hubs_updated_at on public.organization_transport_hubs;
create trigger organization_transport_hubs_updated_at
  before update on public.organization_transport_hubs
  for each row execute function public.set_updated_at();

insert into public.organization_transport_hubs (
  organization_id, name, latitude, longitude, is_primary
)
select id, transport_hub, transport_hub_lat, transport_hub_lng, true
from public.organizations
where transport_hub is not null
  and transport_hub_lat is not null
  and transport_hub_lng is not null
  and not exists (
    select 1 from public.organization_transport_hubs h
    where h.organization_id = organizations.id
  );

create table if not exists public.vehicle_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code text not null,
  display_name text not null,
  passenger_capacity integer not null default 1 check (passenger_capacity between 1 and 8),
  permitted boolean not null default false,
  verification_requirements jsonb not null default '{}'::jsonb,
  safety_rules jsonb not null default '{}'::jsonb,
  jurisdiction text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, code),
  constraint vehicle_categories_code_valid check (code ~ '^[a-z][a-z0-9_-]{1,40}$'),
  constraint vehicle_categories_display_name_not_blank check (length(btrim(display_name)) > 0)
);

create index if not exists vehicle_categories_org_permitted_idx
  on public.vehicle_categories (organization_id, permitted, code);
drop trigger if exists vehicle_categories_updated_at on public.vehicle_categories;
create trigger vehicle_categories_updated_at
  before update on public.vehicle_categories
  for each row execute function public.set_updated_at();

insert into public.vehicle_categories (
  organization_id, code, display_name, passenger_capacity, permitted,
  verification_requirements, safety_rules
)
select o.id, 'car', 'Car', 4, true,
  '{"driverVerification":true,"vehicleVerification":true,"insurance":true}'::jsonb,
  '{"helmetRequired":false}'::jsonb
from public.organizations o
on conflict (organization_id, code) do nothing;

create table if not exists public.ride_event_history (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  from_state text,
  to_state text not null,
  actor_id uuid references public.profiles (id) on delete set null,
  reason text,
  idempotency_key text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (ride_id, idempotency_key)
);

create index if not exists ride_event_history_ride_created_idx
  on public.ride_event_history (ride_id, created_at desc);

create table if not exists public.ride_cancellations (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid references public.rides (id) on delete cascade,
  request_id uuid references public.ride_requests (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_type text not null check (actor_type in ('driver', 'rider', 'admin', 'system')),
  reason text,
  near_departure boolean not null default false,
  policy_version text not null default 'default-notice-v1',
  idempotency_key text not null unique,
  created_at timestamptz not null default timezone('utc', now()),
  constraint ride_cancellations_one_target check (
    (ride_id is not null and request_id is null) or
    (ride_id is null and request_id is not null)
  )
);

create index if not exists ride_cancellations_org_created_idx
  on public.ride_cancellations (organization_id, created_at desc);

create table if not exists public.no_show_disputes (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  opened_by uuid not null references public.profiles (id) on delete cascade,
  subject_user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'under_review', 'confirmed', 'dismissed', 'appealed')),
  evidence jsonb not null default '{}'::jsonb,
  reviewer_id uuid references public.profiles (id) on delete set null,
  review_notes text,
  created_at timestamptz not null default timezone('utc', now()),
  resolved_at timestamptz,
  unique (ride_id, opened_by, subject_user_id)
);

create index if not exists no_show_disputes_org_status_idx
  on public.no_show_disputes (organization_id, status, created_at desc);

create table if not exists public.reliability_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  ride_id uuid references public.rides (id) on delete set null,
  event_type text not null check (event_type in ('completed', 'on_time', 'late_cancel', 'confirmed_no_show')),
  verified boolean not null default false,
  confidence numeric(4, 3) not null default 0 check (confidence between 0 and 1),
  source text not null default 'system',
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, ride_id, event_type)
);

create table if not exists public.matching_outcomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  ride_id uuid not null references public.rides (id) on delete cascade,
  model_version text not null,
  score numeric(6, 5) not null check (score between 0 and 1),
  breakdown jsonb not null default '{}'::jsonb,
  explanation jsonb not null default '[]'::jsonb,
  request_context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists matching_outcomes_org_created_idx
  on public.matching_outcomes (organization_id, created_at desc);

create table if not exists public.matching_feedback (
  id uuid primary key default gen_random_uuid(),
  outcome_id uuid not null references public.matching_outcomes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  label text not null check (label in ('useful', 'not_useful', 'requested', 'accepted', 'completed')),
  comment text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (outcome_id, user_id, label)
);

create table if not exists public.green_impact_records (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null unique references public.rides (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  methodology_version text not null,
  distance_km numeric(12, 3) not null check (distance_km >= 0),
  distance_source text not null check (distance_source in ('directions', 'haversine')),
  passenger_count integer not null check (passenger_count >= 1),
  passenger_km numeric(12, 3) not null check (passenger_km >= 0),
  vehicle_trips_avoided integer not null check (vehicle_trips_avoided >= 0),
  gross_fuel_saved_litres numeric(12, 3) not null check (gross_fuel_saved_litres >= 0),
  detour_fuel_litres numeric(12, 3) not null check (detour_fuel_litres >= 0),
  net_fuel_saved_litres numeric(12, 3) not null check (net_fuel_saved_litres >= 0),
  gross_avoided_co2e_kg numeric(12, 3) not null check (gross_avoided_co2e_kg >= 0),
  detour_co2e_kg numeric(12, 3) not null check (detour_co2e_kg >= 0),
  net_avoided_co2e_kg numeric(12, 3) not null check (net_avoided_co2e_kg >= 0),
  uncertainty text not null check (uncertainty in ('low', 'medium', 'high')),
  assumptions jsonb not null default '{}'::jsonb,
  computed_at timestamptz not null default timezone('utc', now()),
  constraint green_impact_net_not_above_gross check (net_avoided_co2e_kg <= gross_avoided_co2e_kg)
);

create index if not exists green_impact_org_computed_idx
  on public.green_impact_records (organization_id, computed_at desc);

alter table public.emergency_contacts
  add column if not exists consent_status text not null default 'pending'
    check (consent_status in ('pending', 'confirmed', 'revoked')),
  add column if not exists verified_at timestamptz,
  add column if not exists revoked_at timestamptz,
  add column if not exists notification_preferences jsonb not null default '{"safeArrival":true,"safetyAlerts":true}'::jsonb;

create table if not exists public.trip_shares (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  trusted_contact_id uuid not null references public.emergency_contacts (id) on delete cascade,
  consented_at timestamptz not null default timezone('utc', now()),
  revoked_at timestamptz,
  share_scope text not null default 'completion_only' check (share_scope in ('completion_only', 'active_trip')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (ride_id, user_id, trusted_contact_id)
);

create table if not exists public.trip_completion_evidence (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  evidence_type text not null check (evidence_type in ('driver_confirmation', 'rider_confirmation', 'location_estimate', 'admin_review')),
  verified boolean not null default false,
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (ride_id, user_id, evidence_type)
);

alter table public.push_queue
  add column if not exists status text not null default 'queued'
    check (status in ('queued', 'sending', 'sent', 'delivered', 'failed')),
  add column if not exists delivered_at timestamptz,
  add column if not exists provider_message_id text,
  add column if not exists idempotency_key text;

create unique index if not exists push_queue_idempotency_idx
  on public.push_queue (idempotency_key)
  where idempotency_key is not null;

create table if not exists public.notification_delivery_attempts (
  id uuid primary key default gen_random_uuid(),
  push_queue_id uuid not null references public.push_queue (id) on delete cascade,
  provider text not null,
  attempt_number integer not null check (attempt_number > 0),
  status text not null check (status in ('queued', 'sent', 'delivered', 'failed')),
  provider_message_id text,
  error_code text,
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (push_queue_id, attempt_number)
);

create table if not exists public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null,
  organization_id uuid references public.organizations (id) on delete cascade,
  idempotency_key text not null unique,
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default timezone('utc', now()),
  locked_at timestamptz,
  completed_at timestamptz,
  last_error text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists background_jobs_queue_idx
  on public.background_jobs (status, available_at);
drop trigger if exists background_jobs_updated_at on public.background_jobs;
create trigger background_jobs_updated_at
  before update on public.background_jobs
  for each row execute function public.set_updated_at();

create table if not exists public.domain_audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text not null,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists domain_audit_logs_org_created_idx
  on public.domain_audit_logs (organization_id, created_at desc);

create table if not exists public.point_rules (
  code text primary key,
  points integer not null check (points between 0 and 10000),
  enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.point_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  event_type text not null,
  source_id uuid,
  points integer not null check (points >= 0),
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, idempotency_key)
);

create index if not exists point_ledger_org_user_created_idx
  on public.point_ledger (organization_id, user_id, created_at desc);

create table if not exists public.badges (
  code text primary key,
  name text not null,
  description text not null,
  threshold integer not null check (threshold > 0),
  enabled boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  badge_code text not null references public.badges (code) on delete restrict,
  earned_at timestamptz not null default timezone('utc', now()),
  unique (user_id, organization_id, badge_code)
);

create table if not exists public.sustainability_challenges (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  name text not null,
  description text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  target_type text not null check (target_type in ('completed_shared_rides', 'passenger_km', 'points')),
  target_value numeric(12, 2) not null check (target_value > 0),
  points integer not null default 0 check (points >= 0),
  enabled boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  check (ends_at > starts_at)
);

create index if not exists sustainability_challenges_scope_time_idx
  on public.sustainability_challenges (organization_id, starts_at, ends_at);

create table if not exists public.challenge_participation (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.sustainability_challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  progress numeric(12, 2) not null default 0 check (progress >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (challenge_id, user_id)
);

create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  name text not null,
  description text not null,
  points_cost integer not null check (points_cost > 0),
  inventory integer check (inventory is null or inventory >= 0),
  redemption_instructions text,
  enabled boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references public.rewards (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  points_spent integer not null check (points_spent > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'fulfilled', 'rejected', 'cancelled')),
  idempotency_key text not null unique,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

insert into public.point_rules (code, points)
values ('completed_shared_ride', 10)
on conflict (code) do nothing;

insert into public.badges (code, name, description, threshold)
values
  ('first_shared_ride', 'First shared ride', 'Completed your first eligible shared ride.', 1),
  ('shared_commuter_5', 'Shared commuter', 'Completed five eligible shared rides.', 5),
  ('shared_commuter_25', 'Carpool champion', 'Completed twenty-five eligible shared rides.', 25)
on conflict (code) do nothing;

alter table public.notification_preferences
  add column if not exists achievements boolean not null default true;

alter table public.app_notifications drop constraint if exists app_notifications_type_check;
alter table public.app_notifications add constraint app_notifications_type_check
  check (type in (
    'request_received', 'request_accepted', 'request_rejected', 'request_cancelled',
    'ride_cancelled', 'ride_reminder', 'ride_completed', 'rating_reminder',
    'achievement_earned', 'safe_arrival_pending', 'safe_arrival_confirmed'
  ));

create or replace function public.validate_ride_vehicle_category()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.organization_id is null then
    return new;
  end if;
  if not exists (
    select 1 from public.vehicle_categories vc
    where vc.organization_id = new.organization_id
      and vc.code = new.vehicle_category
      and (new.status <> 'active' or vc.permitted)
  ) then
    raise exception 'Vehicle category is not enabled for this organization'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists rides_validate_vehicle_category on public.rides;
create trigger rides_validate_vehicle_category
  before insert or update of organization_id, vehicle_category, status on public.rides
  for each row execute function public.validate_ride_vehicle_category();

create or replace function public.record_ride_event_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.ride_event_history (
      ride_id, organization_id, from_state, to_state, actor_id, idempotency_key
    ) values (
      new.id,
      new.organization_id,
      case when tg_op = 'INSERT' then null else old.status::text end,
      new.status::text,
      auth.uid(),
      format('%s:%s:%s', new.id, coalesce(old.status::text, 'none'), new.status::text)
    ) on conflict (ride_id, idempotency_key) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists rides_record_event_history on public.rides;
create trigger rides_record_event_history
  after insert or update of status on public.rides
  for each row execute function public.record_ride_event_history();

create or replace function public.open_no_show_dispute(
  p_ride_id uuid,
  p_subject_user_id uuid,
  p_evidence jsonb default '{}'::jsonb
)
returns public.no_show_disputes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_ride public.rides%rowtype;
  v_row public.no_show_disputes%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select * into v_ride from public.rides where id = p_ride_id;
  if v_ride.id is null then raise exception 'Ride not found' using errcode = 'P0002'; end if;
  if v_ride.driver_id <> v_user and not public.is_accepted_ride_rider(p_ride_id) then
    raise exception 'Only verified participants can open a no-show dispute' using errcode = '42501';
  end if;
  if p_subject_user_id = v_user then
    raise exception 'A participant cannot report themselves' using errcode = '22023';
  end if;
  if p_subject_user_id <> v_ride.driver_id and not exists (
    select 1 from public.ride_requests rr
    where rr.ride_id = p_ride_id and rr.rider_id = p_subject_user_id and rr.status = 'accepted'
  ) then
    raise exception 'The subject must be a verified participant on this ride' using errcode = '42501';
  end if;
  if v_ride.status not in ('active', 'in_progress', 'completed') then
    raise exception 'This ride cannot be disputed' using errcode = 'check_violation';
  end if;
  insert into public.no_show_disputes (
    ride_id, organization_id, opened_by, subject_user_id, evidence
  ) values (
    p_ride_id, v_ride.organization_id, v_user, p_subject_user_id, coalesce(p_evidence, '{}'::jsonb)
  ) returning * into v_row;
  return v_row;
exception when unique_violation then
  raise exception 'This no-show dispute was already submitted' using errcode = 'check_violation';
end;
$$;

create or replace function public.record_trip_completion_evidence(
  p_ride_id uuid,
  p_evidence_type text,
  p_evidence jsonb default '{}'::jsonb
)
returns public.trip_completion_evidence
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_ride public.rides%rowtype;
  v_row public.trip_completion_evidence%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if p_evidence_type not in ('driver_confirmation', 'rider_confirmation', 'location_estimate') then
    raise exception 'Unsupported completion evidence type' using errcode = '22023';
  end if;
  select * into v_ride from public.rides where id = p_ride_id;
  if v_ride.id is null then raise exception 'Ride not found' using errcode = 'P0002'; end if;
  if v_ride.driver_id <> v_user and not public.is_accepted_ride_rider(p_ride_id) then
    raise exception 'Only verified participants can record completion evidence' using errcode = '42501';
  end if;
  insert into public.trip_completion_evidence (ride_id, user_id, evidence_type, evidence, verified)
  values (p_ride_id, v_user, p_evidence_type, coalesce(p_evidence, '{}'::jsonb), p_evidence_type <> 'location_estimate')
  on conflict (ride_id, user_id, evidence_type) do update set
    evidence = excluded.evidence,
    verified = excluded.verified
  returning * into v_row;
  return v_row;
end;
$$;

alter table public.organization_mobility_config enable row level security;
alter table public.organization_transport_hubs enable row level security;
alter table public.vehicle_categories enable row level security;
alter table public.ride_event_history enable row level security;
alter table public.ride_cancellations enable row level security;
alter table public.no_show_disputes enable row level security;
alter table public.reliability_events enable row level security;
alter table public.matching_outcomes enable row level security;
alter table public.matching_feedback enable row level security;
alter table public.green_impact_records enable row level security;
alter table public.trip_shares enable row level security;
alter table public.trip_completion_evidence enable row level security;
alter table public.notification_delivery_attempts enable row level security;
alter table public.background_jobs enable row level security;
alter table public.domain_audit_logs enable row level security;
alter table public.point_rules enable row level security;
alter table public.point_ledger enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
alter table public.sustainability_challenges enable row level security;
alter table public.challenge_participation enable row level security;
alter table public.rewards enable row level security;
alter table public.reward_redemptions enable row level security;

drop policy if exists organization_mobility_config_select_org on public.organization_mobility_config;
create policy organization_mobility_config_select_org on public.organization_mobility_config
  for select to authenticated using (
    organization_id = (select p.organization_id from public.profiles p where p.id = auth.uid())
  );

drop policy if exists vehicle_categories_select_org on public.vehicle_categories;
create policy vehicle_categories_select_org on public.vehicle_categories
  for select to authenticated using (
    organization_id = (select p.organization_id from public.profiles p where p.id = auth.uid())
  );

drop policy if exists matching_outcomes_select_own on public.matching_outcomes;
create policy matching_outcomes_select_own on public.matching_outcomes
  for select to authenticated using (user_id = auth.uid());
drop policy if exists matching_outcomes_insert_own on public.matching_outcomes;
create policy matching_outcomes_insert_own on public.matching_outcomes
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists matching_feedback_select_own on public.matching_feedback;
create policy matching_feedback_select_own on public.matching_feedback
  for select to authenticated using (user_id = auth.uid());
drop policy if exists matching_feedback_insert_own on public.matching_feedback;
create policy matching_feedback_insert_own on public.matching_feedback
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists green_impact_select_participant on public.green_impact_records;
create policy green_impact_select_participant on public.green_impact_records
  for select to authenticated using (
    exists (select 1 from public.rides r where r.id = ride_id and (r.driver_id = auth.uid() or public.is_accepted_ride_rider(r.id)))
  );

drop policy if exists trip_completion_evidence_select_participant on public.trip_completion_evidence;
create policy trip_completion_evidence_select_participant on public.trip_completion_evidence
  for select to authenticated using (user_id = auth.uid() or public.is_ride_driver(ride_id));
drop policy if exists trip_completion_evidence_insert_own on public.trip_completion_evidence;
create policy trip_completion_evidence_insert_own on public.trip_completion_evidence
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists point_rules_select_authenticated on public.point_rules;
create policy point_rules_select_authenticated on public.point_rules
  for select to authenticated using (true);
drop policy if exists point_ledger_select_own on public.point_ledger;
create policy point_ledger_select_own on public.point_ledger
  for select to authenticated using (user_id = auth.uid());
drop policy if exists badges_select_authenticated on public.badges;
create policy badges_select_authenticated on public.badges
  for select to authenticated using (enabled);
drop policy if exists user_badges_select_own on public.user_badges;
create policy user_badges_select_own on public.user_badges
  for select to authenticated using (user_id = auth.uid());

drop policy if exists rewards_select_org on public.rewards;
create policy rewards_select_org on public.rewards
  for select to authenticated using (
    organization_id is null or organization_id = (select p.organization_id from public.profiles p where p.id = auth.uid())
  );
drop policy if exists reward_redemptions_select_own on public.reward_redemptions;
create policy reward_redemptions_select_own on public.reward_redemptions
  for select to authenticated using (user_id = auth.uid());

grant select on public.organization_mobility_config, public.organization_transport_hubs, public.vehicle_categories to authenticated;
grant select on public.ride_event_history, public.ride_cancellations, public.no_show_disputes, public.reliability_events to authenticated;
grant select, insert on public.matching_outcomes, public.matching_feedback to authenticated;
grant select on public.green_impact_records to authenticated;
grant select, insert on public.trip_shares, public.trip_completion_evidence to authenticated;
grant select on public.point_rules, public.point_ledger, public.badges, public.user_badges to authenticated;
grant select on public.sustainability_challenges, public.challenge_participation, public.rewards, public.reward_redemptions to authenticated;
grant execute on function public.open_no_show_dispute(uuid, uuid, jsonb) to authenticated;
grant execute on function public.record_trip_completion_evidence(uuid, text, jsonb) to authenticated;
grant all on all tables in schema public to service_role;

notify pgrst, 'reload schema';

commit;
