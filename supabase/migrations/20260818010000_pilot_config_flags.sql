-- GreenCommute pilot configuration flags
--
-- Seeds the pilot-tunable feature switches into public.pilot_config (idempotent).
-- Every flag is read via public.pilot_config_bool() (defined in the driver
-- verification migration) which falls back to a caller-chosen default — all
-- reads here are fail-closed: verification requirements default to TRUE,
-- optional features default to FALSE.
--
-- Flag                                   default
--   REQUIRE_ID_VERIFICATION               true    (fail-closed)
--   REQUIRE_DRIVER_VERIFICATION           true    (fail-closed)
--   REQUIRE_VEHICLE_VERIFICATION          false   (opt-in)
--   REQUIRE_INSURANCE_VERIFICATION        false   (opt-in)
--   ENABLE_PAYMENTS                       false   (opt-in)
--   ENABLE_CHAT                           false   (opt-in)
--   ENABLE_PUBLIC_SIGNUP                  false   (opt-in; when true, users may
--                                                     sign up without an invite)
--   PILOT_MODE                            'allowlist'
--
-- PILOT_MODE controls access:
--   'allowlist' (default) — only approved pilot users (account_status = 'active')
--   'open'                — any authenticated user with an active account
--   'closed'              — no one except admins
--
-- Grants: authenticated users can read flags only through the RPCs below.
-- Writes go through admin_set_pilot_config() / set_pilot_mode() (admin only).

-- ---------------------------------------------------------------------------
-- 1. Seed config keys (idempotent)
-- ---------------------------------------------------------------------------
do $$
declare
  v_key text;
  v_default text;
begin
  -- REQUIRE_ID_VERIFICATION (fail-closed: true by default)
  insert into public.pilot_config (key, value)
  values ('REQUIRE_ID_VERIFICATION', 'true'::jsonb)
  on conflict (key) do nothing;

  -- REQUIRE_DRIVER_VERIFICATION (fail-closed: true by default)
  insert into public.pilot_config (key, value)
  values ('REQUIRE_DRIVER_VERIFICATION', 'true'::jsonb)
  on conflict (key) do nothing;

  -- REQUIRE_VEHICLE_VERIFICATION (opt-in: false by default)
  insert into public.pilot_config (key, value)
  values ('REQUIRE_VEHICLE_VERIFICATION', 'false'::jsonb)
  on conflict (key) do nothing;

  -- REQUIRE_INSURANCE_VERIFICATION (opt-in: false by default)
  insert into public.pilot_config (key, value)
  values ('REQUIRE_INSURANCE_VERIFICATION', 'false'::jsonb)
  on conflict (key) do nothing;

  -- ENABLE_PAYMENTS (opt-in: false by default)
  insert into public.pilot_config (key, value)
  values ('ENABLE_PAYMENTS', 'false'::jsonb)
  on conflict (key) do nothing;

  -- ENABLE_CHAT (opt-in: false by default)
  insert into public.pilot_config (key, value)
  values ('ENABLE_CHAT', 'false'::jsonb)
  on conflict (key) do nothing;

  -- ENABLE_PUBLIC_SIGNUP (opt-in: false by default; when true, no invitation
  -- code is required to join the pilot)
  insert into public.pilot_config (key, value)
  values ('ENABLE_PUBLIC_SIGNUP', 'false'::jsonb)
  on conflict (key) do nothing;

  -- PILOT_MODE: 'allowlist' | 'open' | 'closed' (default: 'allowlist')
  insert into public.pilot_config (key, value)
  values ('PILOT_MODE', '"allowlist"'::jsonb)
  on conflict (key) do nothing;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Read-only flag bundle for the client
-- ---------------------------------------------------------------------------
-- Returns every pilot flag with the default applied when the row is missing
-- (or malformed). Fail-closed: unknown/absent rows resolve to the safe default.
create or replace function public.get_pilot_config_bools()
returns table (
  key text,
  value boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select 'REQUIRE_ID_VERIFICATION',         public.pilot_config_bool('REQUIRE_ID_VERIFICATION', true)
  union all
  select 'REQUIRE_DRIVER_VERIFICATION',     public.pilot_config_bool('REQUIRE_DRIVER_VERIFICATION', true)
  union all
  select 'REQUIRE_VEHICLE_VERIFICATION',    public.pilot_config_bool('REQUIRE_VEHICLE_VERIFICATION', false)
  union all
  select 'REQUIRE_INSURANCE_VERIFICATION',  public.pilot_config_bool('REQUIRE_INSURANCE_VERIFICATION', false)
  union all
  select 'ENABLE_PAYMENTS',                 public.pilot_config_bool('ENABLE_PAYMENTS', false)
  union all
  select 'ENABLE_CHAT',                     public.pilot_config_bool('ENABLE_CHAT', false)
  union all
  select 'ENABLE_PUBLIC_SIGNUP',            public.pilot_config_bool('ENABLE_PUBLIC_SIGNUP', false);
$$;

comment on function public.get_pilot_config_bools() is
  'All pilot feature flags as key/value pairs with fail-closed defaults applied. Read-only.';

revoke all on function public.get_pilot_config_bools() from public;
-- anon can read the (non-sensitive) flags so the pre-auth sign-in screen can
-- show/hide the invitation code field; enforcement never depends on the client.
grant execute on function public.get_pilot_config_bools() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Document the config surface
-- ---------------------------------------------------------------------------
comment on table public.pilot_config is
  'Pilot-tunable policy switches. Read via pilot_config_bool()/get_pilot_config_bools();
  writes via admin_set_pilot_config() or set_pilot_mode() (admin only).
  Keys: REQUIRE_ID_VERIFICATION, REQUIRE_DRIVER_VERIFICATION,
  REQUIRE_VEHICLE_VERIFICATION, REQUIRE_INSURANCE_VERIFICATION,
  ENABLE_PAYMENTS, ENABLE_CHAT, ENABLE_PUBLIC_SIGNUP, PILOT_MODE.';

-- ---------------------------------------------------------------------------
-- 4. Pilot access-control functions (forward-fix)
-- ---------------------------------------------------------------------------
-- These were introduced in the admin-system migration (20260817090000) as
-- working-tree edits, but that migration is already applied to the hosted
-- project. Re-define them here (create or replace) so every deployment path
-- converges: fresh installs replace the same definitions harmlessly; the
-- hosted DB gets them for the first time before 20260818020000 depends on
-- them in validate_ride_publish / admin_pilot_metrics.
--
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