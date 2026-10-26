-- GreenCommute admin system: role-based access control, admin surfaces, and audit logs.
--
-- Roles: user < moderator < admin (user_roles table). Every admin RPC re-checks
-- the caller's role server-side — frontend role checks are cosmetic only.
--
-- Permission matrix:
--   moderator + admin: view users/rides/requests/reports/rating reports/safety
--     events/audit logs; resolve reports; resolve rating reports; acknowledge
--     safety events
--   admin only: set roles, suspend/reactivate users, review identity + driver
--     verifications, deactivate rides, set pilot config
--
-- Privacy: admin list endpoints never return KYC internals (provider session
-- ids, provider result refs). Admins see contact + status metadata needed for
-- moderation — never document references.
--
-- Audit: admin_audit_logs rows are written ONLY by security-definer RPCs via
-- log_admin_action(), which is NOT granted to authenticated — clients cannot
-- forge audit entries.

-- ---------------------------------------------------------------------------
-- 1. Roles
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_roles') then
    create type public.app_roles as enum ('user', 'moderator', 'admin');
  end if;
end
$$;

create table public.user_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role public.app_roles not null default 'user',
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.user_roles is
  'Pilot RBAC. Missing row = user. Writes only via admin_set_user_role().';

alter table public.user_roles enable row level security;

grant all on public.user_roles to service_role;

-- Fail-closed: no row (or unknown role) means plain user.
create or replace function public.user_role(p_user_id uuid default auth.uid())
returns public.app_roles
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select ur.role from public.user_roles ur where ur.user_id = p_user_id),
    'user'::public.app_roles
  );
$$;

comment on function public.user_role(uuid) is
  'The caller''s (or given user''s) role. Missing row = user. Never trusts client claims.';

revoke all on function public.user_role(uuid) from public;
grant execute on function public.user_role(uuid) to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.user_role(auth.uid()) = 'admin'::public.app_roles;
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.user_role(auth.uid()) in ('moderator'::public.app_roles, 'admin'::public.app_roles);
$$;

revoke all on function public.is_moderator() from public;
grant execute on function public.is_moderator() to authenticated;

-- Own row or any moderator/admin may read.
create policy user_roles_select_self
  on public.user_roles
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_moderator());

grant select on public.user_roles to authenticated;

-- Legacy name kept for all pre-existing admin RPCs and scripts: admin == pilot admin.
create or replace function public.is_pilot_admin(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.user_role(p_user_id) = 'admin'::public.app_roles;
$$;

comment on function public.is_pilot_admin(uuid) is
  'Legacy alias: true when the user has the admin role in user_roles.';

revoke all on function public.is_pilot_admin(uuid) from public;
grant execute on function public.is_pilot_admin(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Audit log
-- ---------------------------------------------------------------------------
create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles (id) on delete restrict,
  action text not null,
  target_type text not null,
  target_id text not null,
  changes jsonb not null default '{}'::jsonb,
  reason text,
  created_at timestamptz not null default timezone('utc', now())
);

comment on table public.admin_audit_logs is
  'Append-only trail of administrative actions: who, what, when, affected record, and reason.';
comment on column public.admin_audit_logs.target_id is
  'Affected record id as text (e.g. user uuid, ride uuid, user:verification_type for driver items).';
comment on column public.admin_audit_logs.changes is
  'What changed: before/after values or a summary of the decision.';

create index admin_audit_logs_created_at_idx on public.admin_audit_logs (created_at desc);
create index admin_audit_logs_target_idx on public.admin_audit_logs (target_type, target_id);

alter table public.admin_audit_logs enable row level security;

-- Moderators and admins may read the trail; nobody writes it directly.
create policy admin_audit_logs_select_staff
  on public.admin_audit_logs
  for select
  to authenticated
  using (public.is_moderator());

grant select on public.admin_audit_logs to authenticated;
grant all on public.admin_audit_logs to service_role;

-- Internal helper: NOT granted to authenticated, so audit rows can only be
-- created by security-definer RPCs (they run with the table owner's rights).
create or replace function public.log_admin_action(
  p_action text,
  p_target_type text,
  p_target_id text,
  p_changes jsonb default '{}'::jsonb,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_action is null or p_target_type is null or p_target_id is null then
    raise exception 'action, target_type and target_id are required' using errcode = 'check_violation';
  end if;

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, changes, reason)
  values (
    auth.uid(),
    p_action,
    p_target_type,
    p_target_id,
    p_changes,
    nullif(trim(coalesce(p_reason, '')), '')
  );
end;
$$;

revoke all on function public.log_admin_action(text, text, text, jsonb, text) from public;
grant execute on function public.log_admin_action(text, text, text, jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Review-state columns for moderation surfaces
-- ---------------------------------------------------------------------------
alter table public.safety_events
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null,
  add column if not exists review_notes text;

comment on column public.safety_events.reviewed_at is
  'Set by admin_acknowledge_safety_event when staff marks an event as handled. Events stay append-only.';

alter table public.reports
  add column if not exists resolved_by uuid references public.profiles (id) on delete set null;

comment on column public.reports.resolved_by is
  'Staff member who resolved the report.';

-- ---------------------------------------------------------------------------
-- 4. Staff read surfaces (moderator + admin)
-- ---------------------------------------------------------------------------
-- Users: contact + status metadata for moderation, NO KYC internals.
create or replace function public.admin_list_users()
returns table (
  user_id uuid,
  full_name text,
  role_hint public.role_hint,
  account_status public.account_status,
  verification_status public.verification_status,
  driver_verification_complete boolean,
  role public.app_roles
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

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    p.full_name,
    p.role_hint,
    p.account_status,
    p.verification_status,
    public.driver_verification_complete(p.id),
    public.user_role(p.id)
  from public.profiles p
  order by p.full_name asc, p.id asc;
end;
$$;

comment on function public.admin_list_users() is
  'Staff user directory. Never returns provider session ids, provider result refs, or review notes.';

revoke all on function public.admin_list_users() from public;
grant execute on function public.admin_list_users() to authenticated;

create or replace function public.admin_list_rides()
returns table (
  ride_id uuid,
  driver_id uuid,
  driver_name text,
  start_label text,
  end_label text,
  departure_time timestamptz,
  seats_available integer,
  price_per_km numeric,
  is_free boolean,
  status public.ride_status,
  accepted_count integer,
  created_at timestamptz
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

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  return query
  select
    r.id,
    r.driver_id,
    pp.full_name,
    r.start_label,
    r.end_label,
    r.departure_time,
    r.seats_available,
    r.price_per_km,
    r.is_free,
    r.status,
    (select count(*)::integer from public.ride_requests rr
     where rr.ride_id = r.id and rr.status = 'accepted'),
    r.created_at
  from public.rides r
  join public.public_profiles pp on pp.id = r.driver_id
  order by r.created_at desc;
end;
$$;

revoke all on function public.admin_list_rides() from public;
grant execute on function public.admin_list_rides() to authenticated;

create or replace function public.admin_list_ride_requests()
returns table (
  request_id uuid,
  ride_id uuid,
  rider_id uuid,
  rider_name text,
  driver_name text,
  route text,
  status public.ride_request_status,
  created_at timestamptz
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

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  return query
  select
    rr.id,
    rr.ride_id,
    rr.rider_id,
    rider_p.full_name,
    driver_p.full_name,
    r.start_label || ' → ' || r.end_label,
    rr.status,
    rr.created_at
  from public.ride_requests rr
  join public.rides r on r.id = rr.ride_id
  join public.public_profiles rider_p on rider_p.id = rr.rider_id
  join public.public_profiles driver_p on driver_p.id = r.driver_id
  order by rr.created_at desc;
end;
$$;

revoke all on function public.admin_list_ride_requests() from public;
grant execute on function public.admin_list_ride_requests() to authenticated;

create or replace function public.admin_list_reports()
returns table (
  report_id uuid,
  reporter_name text,
  reported_user_name text,
  ride_id uuid,
  reason text,
  details text,
  status public.report_status,
  resolved_by_name text,
  resolved_at timestamptz,
  created_at timestamptz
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

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  return query
  select
    rep.id,
    reporter_p.full_name,
    reported_p.full_name,
    rep.ride_id,
    rep.reason,
    rep.details,
    rep.status,
    resolver_p.full_name,
    rep.resolved_at,
    rep.created_at
  from public.reports rep
  join public.public_profiles reporter_p on reporter_p.id = rep.reporter_id
  join public.public_profiles reported_p on reported_p.id = rep.reported_user_id
  left join public.public_profiles resolver_p on resolver_p.id = rep.resolved_by
  order by rep.created_at desc;
end;
$$;

revoke all on function public.admin_list_reports() from public;
grant execute on function public.admin_list_reports() to authenticated;

create or replace function public.admin_list_rating_reports()
returns table (
  report_id uuid,
  rating_id uuid,
  reporter_name text,
  ratee_name text,
  score integer,
  comment text,
  reason text,
  status text,
  resolved_at timestamptz,
  created_at timestamptz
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

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  return query
  select
    rr.id,
    rr.rating_id,
    reporter_p.full_name,
    ratee_p.full_name,
    rat.score,
    rat.comment,
    rr.reason,
    rr.status::text,
    rr.resolved_at,
    rr.created_at
  from public.rating_reports rr
  join public.ratings rat on rat.id = rr.rating_id
  join public.public_profiles reporter_p on reporter_p.id = rr.reporter_id
  join public.public_profiles ratee_p on ratee_p.id = rat.ratee_id
  order by rr.created_at desc;
end;
$$;

revoke all on function public.admin_list_rating_reports() from public;
grant execute on function public.admin_list_rating_reports() to authenticated;

create or replace function public.admin_list_safety_events()
returns table (
  event_id uuid,
  user_name text,
  event_type public.safety_event_type,
  ride_id uuid,
  target_user_name text,
  metadata jsonb,
  reviewed_at timestamptz,
  reviewed_by_name text,
  review_notes text,
  created_at timestamptz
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

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  return query
  select
    se.id,
    user_p.full_name,
    se.event_type,
    se.ride_id,
    target_p.full_name,
    se.metadata,
    se.reviewed_at,
    reviewer_p.full_name,
    se.review_notes,
    se.created_at
  from public.safety_events se
  join public.public_profiles user_p on user_p.id = se.user_id
  left join public.public_profiles target_p on target_p.id = se.target_user_id
  left join public.public_profiles reviewer_p on reviewer_p.id = se.reviewed_by
  order by se.created_at desc;
end;
$$;

revoke all on function public.admin_list_safety_events() from public;
grant execute on function public.admin_list_safety_events() to authenticated;

create or replace function public.admin_list_audit_logs()
returns table (
  log_id uuid,
  actor_name text,
  action text,
  target_type text,
  target_id text,
  changes jsonb,
  reason text,
  created_at timestamptz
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

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  return query
  select
    l.id,
    p.full_name,
    l.action,
    l.target_type,
    l.target_id,
    l.changes,
    l.reason,
    l.created_at
  from public.admin_audit_logs l
  join public.public_profiles p on p.id = l.actor_id
  order by l.created_at desc
  limit 200;
end;
$$;

revoke all on function public.admin_list_audit_logs() from public;
grant execute on function public.admin_list_audit_logs() to authenticated;

-- Verification queues (admin only — approving users is an admin decision).
create or replace function public.admin_list_driver_verifications()
returns table (
  user_id uuid,
  full_name text,
  email text,
  verification_type public.driver_verification_type,
  status public.verification_status,
  is_dev_mock boolean,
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

  if not public.is_admin() then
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
    dv.notes,
    dv.verified_at,
    dv.expires_at
  from public.driver_verifications dv
  join public.profiles p on p.id = dv.user_id
  order by p.full_name asc, dv.verification_type asc;
end;
$$;

comment on function public.admin_list_driver_verifications() is
  'Admin-only driver verification queue. Never returns provider session ids.';

revoke all on function public.admin_list_driver_verifications() from public;
grant execute on function public.admin_list_driver_verifications() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Staff action RPCs (all write audit rows)
-- ---------------------------------------------------------------------------
-- Roles (admin only)
create or replace function public.admin_set_user_role(
  p_user_id uuid,
  p_role public.app_roles
)
returns public.user_roles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_previous public.app_roles;
  v_row public.user_roles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'check_violation';
  end if;

  -- Lockout protection: an admin can never change their own role.
  if p_user_id = auth.uid() then
    raise exception 'Admins cannot change their own role' using errcode = 'check_violation';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'User not found' using errcode = 'foreign_key_violation';
  end if;

  select role into v_previous from public.user_roles where user_id = p_user_id;

  insert into public.user_roles (user_id, role)
  values (p_user_id, p_role)
  on conflict (user_id) do update
  set role = excluded.role, updated_at = timezone('utc', now())
  returning * into v_row;

  perform public.log_admin_action(
    'user.role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('previous_role', coalesce(v_previous, 'user'::public.app_roles), 'new_role', p_role)
  );

  return v_row;
end;
$$;

comment on function public.admin_set_user_role(uuid, public.app_roles) is
  'Admin-only: assign user/moderator/admin. Cannot change your own role.';

revoke all on function public.admin_set_user_role(uuid, public.app_roles) from public;
grant execute on function public.admin_set_user_role(uuid, public.app_roles) to authenticated;

-- Suspend / reactivate (admin only)
create or replace function public.admin_suspend_user(p_user_id uuid, p_reason text default null)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'check_violation';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Admins cannot suspend themselves' using errcode = 'check_violation';
  end if;

  select * into v_row from public.profiles where id = p_user_id;
  if v_row.id is null then
    raise exception 'User not found' using errcode = 'foreign_key_violation';
  end if;

  if v_row.account_status not in ('active', 'invited') then
    raise exception 'Only active or invited accounts can be suspended' using errcode = 'check_violation';
  end if;

  -- account_status is protected by protect_profile_private_fields for
  -- authenticated sessions; the definer function opts out like
  -- complete_pilot_profile does.
  perform set_config('greencommute.allow_profile_setup', 'true', true);
  update public.profiles
  set account_status = 'suspended'::public.account_status, updated_at = timezone('utc', now())
  where id = p_user_id
  returning * into v_row;
  perform set_config('greencommute.allow_profile_setup', 'false', true);

  perform public.log_admin_action(
    'user.suspended',
    'user',
    p_user_id::text,
    jsonb_build_object('account_status', 'active'::text, 'new_status', 'suspended'::text),
    p_reason
  );

  return v_row;
end;
$$;

revoke all on function public.admin_suspend_user(uuid, text) from public;
grant execute on function public.admin_suspend_user(uuid, text) to authenticated;

create or replace function public.admin_reactivate_user(p_user_id uuid, p_reason text default null)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'check_violation';
  end if;

  select * into v_row from public.profiles where id = p_user_id;
  if v_row.id is null then
    raise exception 'User not found' using errcode = 'foreign_key_violation';
  end if;

  if v_row.account_status is distinct from 'suspended' then
    raise exception 'Only suspended accounts can be reactivated' using errcode = 'check_violation';
  end if;

  perform set_config('greencommute.allow_profile_setup', 'true', true);
  update public.profiles
  set account_status = 'active'::public.account_status, updated_at = timezone('utc', now())
  where id = p_user_id
  returning * into v_row;
  perform set_config('greencommute.allow_profile_setup', 'false', true);

  perform public.log_admin_action(
    'user.reactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('account_status', 'suspended'::text, 'new_status', 'active'::text),
    p_reason
  );

  return v_row;
end;
$$;

revoke all on function public.admin_reactivate_user(uuid, text) from public;
grant execute on function public.admin_reactivate_user(uuid, text) to authenticated;

-- Deactivate a ride (admin only). Uses the same status change as driver
-- cancellation, so the rides_notify_status_change trigger voids pending
-- requests and notifies riders.
create or replace function public.admin_deactivate_ride(p_ride_id uuid, p_reason text default null)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  select * into v_ride
  from public.rides
  where id = p_ride_id
  for update;

  if v_ride.id is null then
    raise exception 'Ride not found' using errcode = 'foreign_key_violation';
  end if;

  if v_ride.status is distinct from 'active' then
    raise exception 'Only active rides can be deactivated' using errcode = 'check_violation';
  end if;

  update public.rides
  set status = 'cancelled'::public.ride_status, updated_at = timezone('utc', now())
  where id = p_ride_id
  returning * into v_ride;

  perform public.log_admin_action(
    'ride.deactivated',
    'ride',
    p_ride_id::text,
    jsonb_build_object('driver_id', v_ride.driver_id, 'status', 'active'::text, 'new_status', 'cancelled'::text),
    p_reason
  );

  return v_ride;
end;
$$;

revoke all on function public.admin_deactivate_ride(uuid, text) from public;
grant execute on function public.admin_deactivate_ride(uuid, text) to authenticated;

-- Resolve user reports (moderator + admin)
create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_status public.report_status,
  p_reason text default null
)
returns public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  if p_status not in ('dismissed', 'actioned') then
    raise exception 'Status must be dismissed or actioned' using errcode = 'check_violation';
  end if;

  update public.reports
  set status = p_status, resolved_at = timezone('utc', now()), resolved_by = auth.uid()
  where id = p_report_id
    and status = 'open'
  returning * into v_report;

  if v_report.id is null then
    raise exception 'Report not found or already resolved' using errcode = 'P0002';
  end if;

  perform public.log_admin_action(
    'report.resolved',
    'report',
    p_report_id::text,
    jsonb_build_object('reported_user_id', v_report.reported_user_id, 'new_status', p_status),
    p_reason
  );

  return v_report;
end;
$$;

revoke all on function public.admin_resolve_report(uuid, public.report_status, text) from public;
grant execute on function public.admin_resolve_report(uuid, public.report_status, text) to authenticated;

-- Acknowledge safety events (moderator + admin). Events stay append-only.
create or replace function public.admin_acknowledge_safety_event(
  p_event_id uuid,
  p_reason text default null
)
returns public.safety_events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.safety_events%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_moderator() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  update public.safety_events
  set reviewed_at = timezone('utc', now()), reviewed_by = auth.uid(),
      review_notes = nullif(trim(coalesce(p_reason, '')), '')
  where id = p_event_id
  returning * into v_event;

  if v_event.id is null then
    raise exception 'Event not found' using errcode = 'foreign_key_violation';
  end if;

  perform public.log_admin_action(
    'safety_event.acknowledged',
    'safety_event',
    p_event_id::text,
    jsonb_build_object('user_id', v_event.user_id, 'event_type', v_event.event_type),
    p_reason
  );

  return v_event;
end;
$$;

revoke all on function public.admin_acknowledge_safety_event(uuid, text) from public;
grant execute on function public.admin_acknowledge_safety_event(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Existing admin RPCs: audit-trail instrumentation
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_verification(
  p_verification_id uuid,
  p_decision public.verification_status,
  p_review_notes text default null
)
returns public.identity_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.identity_verifications%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_decision not in ('verified', 'rejected', 'expired') then
    raise exception 'Decision must be verified, rejected, or expired' using errcode = 'check_violation';
  end if;

  update public.identity_verifications
  set
    status = p_decision,
    reviewed_at = timezone('utc', now()),
    reviewed_by = auth.uid(),
    review_notes = nullif(trim(coalesce(p_review_notes, '')), ''),
    updated_at = timezone('utc', now())
  where id = p_verification_id
    and status = 'pending'
  returning * into row;

  if row.id is null then
    raise exception 'Verification not found or not pending review' using errcode = 'P0002';
  end if;

  perform public.log_admin_action(
    'identity_verification.reviewed',
    'verification',
    p_verification_id::text,
    jsonb_build_object('user_id', row.user_id, 'decision', p_decision),
    p_review_notes
  );

  return row;
end;
$$;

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
  row public.driver_verifications%rowtype;
  v_target text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'check_violation';
  end if;

  v_target := p_user_id::text || ':' || p_verification_type::text;

  if p_status = 'unverified' then
    delete from public.driver_verifications
    where user_id = p_user_id and verification_type = p_verification_type;
    perform public.log_admin_action(
      'driver_verification.removed',
      'driver_verification',
      v_target,
      jsonb_build_object('user_id', p_user_id, 'verification_type', p_verification_type),
      p_notes
    );
    return null;
  end if;

  if p_status not in ('pending', 'verified', 'rejected', 'expired') then
    raise exception 'Invalid status' using errcode = 'check_violation';
  end if;

  insert into public.driver_verifications (
    user_id, verification_type, status, provider, provider_session_id,
    is_dev_mock, notes, verified_at, expires_at, reviewed_by
  )
  values (
    p_user_id,
    p_verification_type,
    p_status,
    'manual',
    null,
    false,
    nullif(trim(coalesce(p_notes, '')), ''),
    case when p_status = 'verified' then timezone('utc', now()) else null end,
    case when p_status = 'verified' then coalesce(p_expires_at, timezone('utc', now()) + interval '12 months') else p_expires_at end,
    auth.uid()
  )
  on conflict (user_id, verification_type) do update
  set
    status = excluded.status,
    notes = coalesce(excluded.notes, driver_verifications.notes),
    verified_at = excluded.verified_at,
    expires_at = excluded.expires_at,
    reviewed_by = excluded.reviewed_by,
    updated_at = timezone('utc', now())
  returning * into row;

  perform public.log_admin_action(
    'driver_verification.reviewed',
    'driver_verification',
    v_target,
    jsonb_build_object('user_id', p_user_id, 'verification_type', p_verification_type, 'decision', p_status, 'is_dev_mock', row.is_dev_mock),
    p_notes
  );

  return row;
end;
$$;

-- Rating reports: moderated by staff (moderator + admin), with audit.
create or replace function public.resolve_rating_report(
  p_report_id uuid,
  p_status text
)
returns public.rating_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_report public.rating_reports%rowtype;
  v_ratee_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;

  if not public.is_moderator() then
    raise exception 'Only staff can resolve reports'
      using errcode = 'insufficient_privilege';
  end if;

  if p_status not in ('dismissed', 'removed') then
    raise exception 'Status must be dismissed or removed'
      using errcode = 'check_violation';
  end if;

  select * into v_report
  from public.rating_reports
  where id = p_report_id
  for update;

  if v_report.id is null then
    raise exception 'Report not found' using errcode = 'foreign_key_violation';
  end if;

  select ratee_id into v_ratee_id
  from public.ratings
  where id = v_report.rating_id;

  update public.rating_reports
  set status = p_status,
      resolved_at = timezone('utc', now())
  where id = p_report_id
  returning * into v_report;

  -- A removed rating leaves the aggregates immediately; the audit row stays.
  if p_status = 'removed' and v_ratee_id is not null then
    perform public.refresh_profile_rating_aggregates_for(v_ratee_id);
  end if;

  perform public.log_admin_action(
    'rating_report.resolved',
    'rating_report',
    p_report_id::text,
    jsonb_build_object('rating_id', v_report.rating_id, 'ratee_id', v_ratee_id, 'new_status', p_status)
  );

  return v_report;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Pilot access control and mode management (admin only)
-- ---------------------------------------------------------------------------
-- is_user_pilot_allowed(p_user_id?) -> boolean
--   Fail-closed pilot membership check. The frontend never decides access —
--   every enforcement point calls this server-side.
--     * admins are always allowed
--     * PILOT_MODE 'closed'    -> nobody except admins
--     * PILOT_MODE 'open'      -> any user with account_status = 'active'
--     * PILOT_MODE 'allowlist' (default) -> approved pilot users only
--       (account_status = 'active'; users are approved via
--       admin_approve_user() after redeeming an invitation)
create or replace function public.is_user_pilot_allowed(p_user_id uuid default null)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := coalesce(p_user_id, auth.uid());
  v_mode text;
  v_status public.account_status;
begin
  if v_uid is null then
    return false;
  end if;

  -- Admins are always allowed.
  if public.user_role(v_uid) = 'admin'::public.app_roles then
    return true;
  end if;

  select coalesce(pc.value #>> '{}', 'allowlist') into v_mode
  from public.pilot_config pc
  where pc.key = 'PILOT_MODE';

  if v_mode = 'closed' then
    return false;
  end if;

  select account_status into v_status
  from public.profiles
  where id = v_uid;

  -- Both 'open' and 'allowlist' modes require an approved (active) account.
  -- In allowlist mode the set of approved users IS the allowlist.
  return v_status = 'active'::public.account_status;
end;
$$;

comment on function public.is_user_pilot_allowed(uuid) is
  'Pilot membership check (fail-closed). Admins always allowed; otherwise the
  account must be active (approved). PILOT_MODE: allowlist (default), open, closed.';

revoke all on function public.is_user_pilot_allowed(uuid) from public;
grant execute on function public.is_user_pilot_allowed(uuid) to authenticated;

-- get_pilot_mode() -> text
--   Gets the current pilot mode: allowlist (default), open, or closed.
create or replace function public.get_pilot_mode()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_mode text;
begin
  select coalesce(pc.value #>> '{}', 'allowlist') into v_mode
  from public.pilot_config pc
  where pc.key = 'PILOT_MODE';

  if v_mode not in ('allowlist', 'open', 'closed') then
    return 'allowlist';
  end if;
  return v_mode;
end;
$$;

comment on function public.get_pilot_mode() is
  'Gets the current pilot mode: allowlist (default), open, or closed.';

revoke all on function public.get_pilot_mode() from public;
grant execute on function public.get_pilot_mode() to authenticated;

-- set_pilot_mode(p_mode text) -> text
--   Sets the pilot mode. Admin only. Modes: 'allowlist', 'open', 'closed'.
create or replace function public.set_pilot_mode(p_mode text)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_mode not in ('allowlist', 'open', 'closed') then
    raise exception 'Invalid pilot mode. Must be one of: allowlist, open, closed'
      using errcode = 'check_violation';
  end if;

  insert into public.pilot_config (key, value)
  values ('PILOT_MODE', to_jsonb(p_mode))
  on conflict (key) do update
  set value = excluded.value, updated_at = timezone('utc', now());

  perform public.log_admin_action(
    'pilot.mode_changed',
    'pilot_config',
    'PILOT_MODE',
    jsonb_build_object('new_mode', p_mode)
  );

  return p_mode;
end;
$$;

comment on function public.set_pilot_mode(text) is
  'Admin-only: set pilot mode. allowlist (default, approved users only),
  open (any active account), closed (admins only).';

revoke all on function public.set_pilot_mode(text) from public;
grant execute on function public.set_pilot_mode(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Privacy safety net: no KYC internals ever reach staff list endpoints
-- ---------------------------------------------------------------------------
do $$
declare
  v_leaked text;
begin
  -- public_profiles stays the only ride-adjacent identity source and must stay clean.
  select string_agg('public_profiles.' || column_name, ', ' order by column_name)
    into v_leaked
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'public_profiles'
    and column_name in (
      'provider_session_id',
      'provider_result_ref',
      'review_notes',
      'phone',
      'email',
      'verification_status',
      'account_status'
    );

  if v_leaked is not null then
    raise exception 'public_profiles must not expose private columns: %', v_leaked;
  end if;
end
$$;