// ponytail: Asia/Kolkata is the closed-pilot zone. Pass a timezone when a second campus exists.

const ZONE = 'Asia/Kolkata';

const ORG_STATUSES = new Set(['active', 'inactive', 'suspended', 'banned']);

/** List pages stay bounded. Callers pass limit and offset; anything else falls back to the first 50. */
export function pageWindow(query = {}) {
  const limitValue = Number(query.limit);
  const offsetValue = Number(query.offset);
  const limit = Number.isFinite(limitValue)
    ? Math.min(100, Math.max(1, Math.trunc(limitValue)))
    : 50;
  const offset = Number.isFinite(offsetValue) ? Math.max(0, Math.trunc(offsetValue)) : 0;
  return { limit, offset };
}

export function toCsv(rows) {
  const list = rows ?? [];
  if (!list.length) return '';
  const keys = Object.keys(list[0]);
  const cell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return [
    keys.map(cell).join(','),
    ...list.map((row) => keys.map((key) => cell(row[key])).join(',')),
  ].join('\n');
}

export function isUuid(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

export function parseCoordinate(value, min, max) {
  const number =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value.trim()) : NaN;
  if (!Number.isFinite(number) || number < min || number > max) return null;
  return number;
}

/** Empty means "use fallback". Anything outside the allowed set is rejected. */
export function organizationStatus(value, fallback = 'active') {
  if (value == null || value === '') return fallback;
  const status = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return ORG_STATUSES.has(status) ? status : null;
}

/** Admins may filter by a real org id. Moderators are pinned to their own org. */
export function scopedOrg(admin, requested) {
  if (admin.role !== 'admin') {
    return admin.organizationId || '00000000-0000-0000-0000-000000000000';
  }
  return isUuid(requested) ? requested : null;
}

export function dayKey(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-CA', { timeZone: ZONE });
}

function clock(iso) {
  if (!iso) return { date: '', time: '' };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: '', time: '' };
  return {
    date: date.toLocaleDateString('en-CA', { timeZone: ZONE }),
    time: date.toLocaleTimeString('en-GB', {
      timeZone: ZONE,
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export function mapRide(row) {
  const accepted = (row.requests ?? []).filter((request) => request.status === 'accepted').length;
  const seatsLeft = Number(row.seats_available ?? 0);
  const when = clock(row.departure_time);
  return {
    id: row.id,
    driver: row.driver?.full_name || 'Unknown',
    org: row.organization?.name || '—',
    start: row.start_label || 'Unknown',
    dest: row.end_label || 'Unknown',
    date: when.date,
    time: when.time,
    seats: seatsLeft + accepted,
    booked: accepted,
    status: row.status || 'active',
  };
}

export function mapBooking(row) {
  const ride = row.ride ?? {};
  const route =
    ride.start_label && ride.end_label ? `${ride.start_label} → ${ride.end_label}` : 'Unknown';
  return {
    id: row.id,
    passenger: row.rider?.full_name || 'Unknown',
    ride: route,
    org: ride.organization?.name || '—',
    driver: ride.driver?.full_name || 'Unknown',
    date: ride.departure_time || row.created_at || '',
    seats: 1,
    status: row.status || 'pending',
    created: row.created_at || '',
  };
}

const REPORT_STATUSES = new Set(['open', 'dismissed', 'actioned']);

/** Returns the columns to persist for a report decision, or null when the status is not allowed. */
export function reportDecision(status, now = new Date()) {
  if (!REPORT_STATUSES.has(status)) return null;
  return {
    status,
    resolved_at: status === 'open' ? null : now.toISOString(),
  };
}

export function mapReport(row) {
  return {
    id: row.id,
    reporter: row.reporter?.full_name || 'Unknown',
    target: row.target?.full_name || 'Unknown',
    type: row.reason || 'Other',
    priority: '—',
    status: row.status || 'open',
    created: row.created_at || '',
    assignedTo: 'Unassigned',
    org: row.reporter?.organization?.name || '—',
    description: row.details || row.reason || '',
  };
}

export function mapProfile(row) {
  const role = Array.isArray(row.user_role) ? row.user_role[0]?.role : row.user_role?.role;
  return {
    id: row.id,
    name: row.full_name || 'Unknown',
    full_name: row.full_name || 'Unknown',
    org: row.organization?.name || '—',
    email: row.email || '',
    phone: row.phone || '',
    role: role || row.role_hint || 'rider',
    status: row.account_status || 'active',
    organization_id: row.organization_id ?? null,
  };
}

export function mapAdmin(row) {
  const profile = row.profile ?? {};
  return {
    id: profile.id,
    name: profile.full_name || 'Unknown',
    email: profile.email || '',
    org: profile.organization?.name || '—',
    role: row.role,
    status: profile.account_status || 'active',
    lastLogin: row.updated_at || '',
    created: profile.created_at || '',
  };
}

export function organizationStats(orgs, profiles, roles, rides, requests) {
  const roleByUser = new Map(roles.map((role) => [role.user_id, role.role]));
  return (orgs ?? []).map((org) => {
    const orgProfiles = profiles.filter((profile) => profile.organization_id === org.id);
    const orgRides = rides.filter((ride) => ride.organization_id === org.id);
    const rideIds = new Set(orgRides.map((ride) => ride.id));
    return {
      ...org,
      location: org.transport_hub || org.config?.location || '—',
      users: orgProfiles.length,
      activeRides: orgRides.filter((ride) => ride.status === 'active').length,
      admins: orgProfiles.filter((profile) => {
        const role = roleByUser.get(profile.id);
        return role === 'admin' || role === 'moderator';
      }).length,
      bookings: requests.filter((request) => rideIds.has(request.ride_id)).length,
      created: org.created_at,
      lastActivity: org.updated_at,
    };
  });
}

export function analytics({ orgs, rides, profiles, requests, days = 30, now = new Date() }) {
  const rideOrg = new Map(rides.map((ride) => [ride.id, ride.organization_id]));
  const today = dayKey(now.toISOString());
  const start = new Date(`${today}T00:00:00+05:30`);
  const series = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(start.getTime() - offset * 86400000);
    const key = dayKey(day.toISOString());
    const onDay = (iso) => dayKey(iso) === key;
    series.push({
      d: key,
      users: profiles.filter((profile) => onDay(profile.created_at)).length,
      rides: rides.filter((ride) => onDay(ride.created_at)).length,
      bookings: requests.filter((request) => onDay(request.created_at)).length,
      completed: rides.filter(
        (ride) => ride.status === 'completed' && onDay(ride.departure_time || ride.created_at),
      ).length,
      cancelled: rides.filter((ride) => ride.status === 'cancelled' && onDay(ride.created_at))
        .length,
    });
  }
  return {
    series,
    orgBars: orgs.map((org) => ({
      name: org.name,
      rides: rides.filter((ride) => ride.organization_id === org.id).length,
      bookings: requests.filter((request) => rideOrg.get(request.ride_id) === org.id).length,
    })),
  };
}

export function mapSettings(rows) {
  const flag = (key, fallback) => {
    const row = (rows ?? []).find((item) => item.key === key);
    if (!row) return fallback;
    return row.value === true || row.value === 'true';
  };
  return {
    maintenanceMode: false,
    maxRideAge: 10,
    requireLicense: flag('REQUIRE_DRIVER_VERIFICATION', true),
    requireInsurance: flag('REQUIRE_INSURANCE_VERIFICATION', false),
  };
}
