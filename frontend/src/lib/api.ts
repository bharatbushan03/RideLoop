import { performanceEvent, performanceNow } from './performance';
import {
  COMMUTER_LEADERBOARD_METRICS,
  DEMO_ANNOUNCEMENTS,
  DEMO_AUDIT,
  DEMO_BOOKINGS,
  DEMO_INVITATIONS,
  DEMO_MEMBERS,
  DEMO_ORGANIZATIONS,
  DEMO_REPORTS,
  DEMO_RIDES,
  DEMO_VERIFICATIONS,
  ORGANIZATION_LEADERBOARD_METRICS,
  ORG_ANALYTICS_SERIES,
  ORG_GREEN_IMPACT,
  ORG_SUMMARY_COUNTS,
  emptyOrgAnalyticsSeries,
  getOrgEmailError,
  isValidOrgEmail,
  sumPlatformAnalyticsSeries,
  sumPlatformGreenImpact,
  sumPlatformSummary,
} from './demo-data';

export const apiBase = '';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Extract the ?org= query param from the full path. */
function orgFromQuery(path: string): string | null {
  return new URLSearchParams(path.split('?')[1] || '').get('org');
}

function jsonResponse(payload: unknown, status: number, requestId: string, path: string, startedAt: number): Response {
  const response = new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Request-ID': requestId },
  });
  performanceEvent('api.client', {
    path,
    requestId,
    status: response.status,
    sessionMs: 0,
    networkMs: 0,
    totalMs: Number((performanceNow() - startedAt).toFixed(1)),
  });
  return response;
}

export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const startedAt = performanceNow();
  const cleanPath = path.split('?')[0];
  const method = (init.method || 'GET').toUpperCase();
  const requestId = `demo-${Date.now().toString(36)}`;
  const orgParam = orgFromQuery(path);
  let payload: unknown = {};
  let status = 200;

  if (cleanPath === '/api/me') {
    payload = {
      id: 'demo-admin',
      role: 'admin',
      organizationId: null,
      name: 'Bharat Lashotra',
      email: 'bharat.lashotra@rideloop.in',
      devOpen: true,
    };
  } else if (cleanPath === '/api/organizations' && method === 'GET') {
    payload = orgParam
      ? DEMO_ORGANIZATIONS.filter((item) => item.id === orgParam)
      : DEMO_ORGANIZATIONS;
  } else if (cleanPath === '/api/organizations' && method === 'POST') {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const orgId = `org-${String(body.name || 'new').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
    const created = {
      id: orgId,
      name: String(body.name || 'New Organization'),
      location: String(body.transport_hub || 'Jammu'),
      transport_hub: String(body.transport_hub || 'Jammu'),
      status: String(body.status || 'active'),
      logoUrl: body.logo_url ? String(body.logo_url) : '',
      users: 1,
      rides: 0,
      activeRides: 0,
      admins: 1,
      bookings: 0,
    };
    DEMO_ORGANIZATIONS.push(created);
    ORG_SUMMARY_COUNTS[orgId] = { members: 1, rides: 0, activeRides: 0, bookings: 0 };
    ORG_GREEN_IMPACT[orgId] = { trips: 0, netFuelSavedLitres: 0, netAvoidedCo2eKg: 0, vehicleTripsAvoided: 0, treesEquivalent: 0, energySavedKwh: 0 };
    ORG_ANALYTICS_SERIES[orgId] = emptyOrgAnalyticsSeries();
    payload = created;
  } else if (cleanPath.startsWith('/api/organizations/') && method === 'GET') {
    const organizationId = cleanPath.split('/').pop();
    payload = DEMO_ORGANIZATIONS.find((item) => item.id === organizationId) ?? {};
  } else if (cleanPath.startsWith('/api/organizations/') && method === 'PUT') {
    const organizationId = cleanPath.split('/').pop();
    const organization = DEMO_ORGANIZATIONS.find((item) => item.id === organizationId);
    const body =
      typeof init.body === 'string'
        ? (JSON.parse(init.body) as { logo_url?: string | null; status?: string })
        : {};
    if (organization) {
      if (body.logo_url !== undefined) {
        organization.logoUrl = body.logo_url || '';
      }
      if (body.status) organization.status = body.status;
      payload = organization;
    }
  } else if (cleanPath === '/api/profiles' && method === 'GET') {
    // Only platform admin (no orgParam) sees all members; org admins only see their own org's members
    payload = orgParam
      ? DEMO_MEMBERS.filter((m) => m.organization_id === orgParam)
      : DEMO_MEMBERS;
  } else if (cleanPath === '/api/profiles' && method === 'POST') {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.full_name || '').trim();
    const phone = String(body.phone || '').trim();
    const staffRole = String(body.staff_role || 'user');
    const orgId =
      staffRole === 'admin' && !body.organization_id
        ? null
        : String(body.organization_id || 'org-miet');
    if (!isValidOrgEmail(email, orgId)) {
      return jsonResponse({ error: getOrgEmailError(orgId) }, 400, requestId, path, startedAt);
    }
    const existing = DEMO_MEMBERS.find((m) => m.email.toLowerCase() === email);
    if (existing) {
      payload = { alreadyRegistered: true, emailSent: false, profile: existing };
    } else {
      const org = orgId ? DEMO_ORGANIZATIONS.find((o) => o.id === orgId) : null;
      const created = {
        id: `user-${Date.now().toString(36)}`,
        name: fullName,
        email,
        phone,
        role: staffRole === 'moderator' || staffRole === 'admin' ? 'Admin' : 'Rider',
        status: 'Active',
        org: org?.name || 'GreenCommute Platform',
        organization_id: orgId,
        avatar_url: DEMO_MEMBERS[0].avatar_url,
      };
      DEMO_MEMBERS.unshift(created);
      if (orgId && ORG_SUMMARY_COUNTS[orgId]) ORG_SUMMARY_COUNTS[orgId].members += 1;
      if (org) org.users += 1;
      const code = `${(orgId || 'PLATFORM').replace('org-', '').toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      DEMO_INVITATIONS.unshift({
        id: `invite-${Date.now().toString(36)}`,
        code,
        email,
        role_hint: staffRole === 'moderator' || staffRole === 'admin' ? 'admin' : 'rider',
        status: 'pending',
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 14 * 86400 * 1000).toISOString(),
        organization_id: orgId || 'org-miet',
      });
      payload = { alreadyRegistered: false, emailSent: true, code, profile: created };
    }
  } else if (cleanPath === '/api/profiles/bulk' && method === 'POST') {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const rows = Array.isArray(body.members)
      ? body.members
      : Array.isArray(body.rows)
        ? body.rows
        : [];
    const orgId = String(body.organization_id || 'org-miet');
    const org = DEMO_ORGANIZATIONS.find((o) => o.id === orgId);
    const results = rows.map((row: { row?: number; full_name?: string; email?: string; phone?: string }, index: number) => {
      const email = String(row.email || '').trim().toLowerCase();
      const fullName = String(row.full_name || '').trim();
      if (!isValidOrgEmail(email, orgId)) {
        return { row: row.row ?? index + 1, full_name: fullName, email, status: 'failed' as const, message: getOrgEmailError(orgId) };
      }
      if (DEMO_MEMBERS.some((m) => m.email.toLowerCase() === email)) {
        return { row: row.row ?? index + 1, full_name: fullName, email, status: 'alreadyRegistered' as const, message: 'Already registered.' };
      }
      DEMO_MEMBERS.unshift({
        id: `user-${Date.now().toString(36)}-${index}`,
        name: fullName,
        email,
        phone: String(row.phone || ''),
        role: 'Rider',
        status: 'Active',
        org: org?.name || 'MIET Campus',
        organization_id: orgId,
        avatar_url: DEMO_MEMBERS[0].avatar_url,
      });
      if (ORG_SUMMARY_COUNTS[orgId]) ORG_SUMMARY_COUNTS[orgId].members += 1;
      if (org) org.users += 1;
      return { row: row.row ?? index + 1, full_name: fullName, email, status: 'invited' as const, message: 'Invitation created.' };
    });
    payload = {
      total: results.length,
      invited: results.filter((r: { status: string }) => r.status === 'invited').length,
      alreadyRegistered: results.filter((r: { status: string }) => r.status === 'alreadyRegistered').length,
      failed: results.filter((r: { status: string }) => r.status === 'failed').length,
      results,
    };
  } else if (cleanPath.startsWith('/api/profiles/') && method === 'PATCH') {
    const memberId = cleanPath.split('/').pop();
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const member = DEMO_MEMBERS.find((m) => m.id === memberId);
    if (member && body.account_status) {
      member.status = String(body.account_status).replace(/^[a-z]/, (c) => c.toUpperCase());
    }
    payload = member ?? {};
  } else if (cleanPath === '/api/invitations') {
    payload = orgParam
      ? DEMO_INVITATIONS.filter((i) => i.organization_id === orgParam)
      : DEMO_INVITATIONS;
  } else if (cleanPath === '/api/rides' && method === 'GET') {
    payload = orgParam
      ? DEMO_RIDES.filter((r) => r.organization_id === orgParam)
      : DEMO_RIDES;
  } else if (cleanPath === '/api/rides' && method === 'POST') {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const orgId = String(body.organization_id || orgParam || 'org-miet');
    const org = DEMO_ORGANIZATIONS.find((o) => o.id === orgId);
    const created = {
      id: `ride-${Date.now().toString(36)}`,
      driver: String(body.driver || 'Member'),
      org: org?.name || 'MIET Campus',
      organization_id: orgId,
      start: String(body.start || 'Origin'),
      dest: String(body.dest || org?.name || 'Destination'),
      date: String(body.date || new Date().toISOString().split('T')[0]),
      time: String(body.time || '09:00 AM'),
      seats: Number(body.seats || 4),
      booked: 0,
      status: 'Upcoming',
    };
    DEMO_RIDES.unshift(created);
    if (ORG_SUMMARY_COUNTS[orgId]) {
      ORG_SUMMARY_COUNTS[orgId].rides += 1;
      ORG_SUMMARY_COUNTS[orgId].activeRides += 1;
    }
    if (org) {
      org.rides += 1;
      org.activeRides += 1;
    }
    payload = created;
  } else if (cleanPath === '/api/bookings') {
    payload = orgParam
      ? DEMO_BOOKINGS.filter((b) => b.organization_id === orgParam)
      : DEMO_BOOKINGS;
  } else if (cleanPath === '/api/reports' && method === 'GET') {
    payload = orgParam
      ? DEMO_REPORTS.filter((r) => r.organization_id === orgParam)
      : DEMO_REPORTS;
  } else if (cleanPath.startsWith('/api/reports/') && method === 'PATCH') {
    const reportId = cleanPath.split('/').pop();
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const report = DEMO_REPORTS.find((r) => r.id === reportId);
    if (report && body.status) report.status = String(body.status);
    payload = report ?? {};
  } else if (cleanPath === '/api/platform/audit-logs') {
    payload = orgParam ? [] : DEMO_AUDIT;
  } else if (cleanPath === '/api/announcements' && method === 'GET') {
    payload = orgParam
      ? DEMO_ANNOUNCEMENTS.filter((a) => a.organization_id === orgParam || a.organization_id === null)
      : DEMO_ANNOUNCEMENTS;
  } else if (cleanPath === '/api/announcements' && method === 'POST') {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const orgId = body.organization_id ? String(body.organization_id) : null;
    const org = orgId ? DEMO_ORGANIZATIONS.find((o) => o.id === orgId) : null;
    const created = {
      id: `announcement-${Date.now().toString(36)}`,
      title: String(body.title || ''),
      body: String(body.body || ''),
      org: org?.name || 'All organizations',
      organization_id: orgId,
      status: 'Published',
      created: new Date().toISOString(),
    };
    DEMO_ANNOUNCEMENTS.unshift(created);
    payload = created;
  } else if (cleanPath === '/api/summary') {
    if (orgParam) {
      const orgCounts = ORG_SUMMARY_COUNTS[orgParam] ?? { members: 0, rides: 0, activeRides: 0, bookings: 0 };
      payload = {
        organizations: 1,
        members: orgCounts.members,
        rides: orgCounts.rides,
        activeRides: orgCounts.activeRides,
        bookings: orgCounts.bookings,
        pendingInvitations: DEMO_INVITATIONS.filter((i) => i.organization_id === orgParam).length,
      };
    } else {
      const platformSum = sumPlatformSummary();
      payload = {
        ...platformSum,
        pendingInvitations: DEMO_INVITATIONS.length,
      };
    }
  } else if (cleanPath === '/api/analytics') {
    payload = {
      series: orgParam
        ? (ORG_ANALYTICS_SERIES[orgParam] ?? emptyOrgAnalyticsSeries())
        : sumPlatformAnalyticsSeries(),
    };
  } else if (cleanPath === '/api/green-impact') {
    const impact = orgParam
      ? (ORG_GREEN_IMPACT[orgParam] ?? { trips: 0, netFuelSavedLitres: 0, netAvoidedCo2eKg: 0, vehicleTripsAvoided: 0, treesEquivalent: 0, energySavedKwh: 0 })
      : sumPlatformGreenImpact();
    payload = {
      summary: impact,
      labels: { fuel: 'Estimated fuel saved', co2e: 'Estimated CO2e avoided' },
      methodologyVersion: 'demo-v1',
    };
  } else if (cleanPath === '/api/leaderboard') {
    const sortParam = new URLSearchParams(path.split('?')[1] || '').get('sort') || 'fuel';
    const organizationNameById = new Map(DEMO_ORGANIZATIONS.map((org) => [org.id, org.name]));
    const visibleOrganizations = orgParam
      ? DEMO_ORGANIZATIONS.filter((org) => org.id === orgParam)
      : DEMO_ORGANIZATIONS;
    const organizations = visibleOrganizations
      .map((organization) => {
        const metrics = ORGANIZATION_LEADERBOARD_METRICS.find((row) => row.id === organization.id);
        return {
          rank: 0,
          id: organization.id,
          name: organization.name,
          organizationName: organization.name,
          ridesOffered: metrics?.ridesOffered ?? 0,
          ridesCompleted: metrics?.ridesCompleted ?? 0,
          ratingAvg: metrics?.ratingAvg ?? 0,
          ratingCount: metrics?.ratingCount ?? 0,
          netFuelSavedLitres: metrics?.netFuelSavedLitres ?? 0,
          netAvoidedCo2eKg: metrics?.netAvoidedCo2eKg ?? 0,
          costSavedInr: metrics?.costSavedInr ?? 0,
        };
      })
      .sort((a, b) => (
        sortParam === 'co2'
          ? b.netAvoidedCo2eKg - a.netAvoidedCo2eKg
          : sortParam === 'cost'
            ? b.costSavedInr - a.costSavedInr
            : sortParam === 'rides'
              ? b.ridesOffered - a.ridesOffered
              : sortParam === 'rating'
                ? b.ratingAvg - a.ratingAvg
                : b.netFuelSavedLitres - a.netFuelSavedLitres
      ))
      .map((row, index) => ({ ...row, rank: index + 1 }));
    const commuters = DEMO_MEMBERS
      .map((member) => {
        const metrics = COMMUTER_LEADERBOARD_METRICS.find(([id]) => id === member.id);
        if (!metrics || (orgParam && member.organization_id !== orgParam)) return null;
        const [, ridesOffered, ridesCompleted, ratingAvg, ratingCount, fuel, co2, cost] = metrics;
        return {
          rank: 0,
          id: member.id,
          name: member.name,
          avatarUrl: member.avatar_url ?? null,
          organizationName: (member.organization_id && organizationNameById.get(member.organization_id)) || member.org,
          ridesOffered,
          ridesCompleted,
          ratingAvg,
          ratingCount,
          netFuelSavedLitres: fuel,
          netAvoidedCo2eKg: co2,
          costSavedInr: cost,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null)
      .sort((a, b) => (
        sortParam === 'co2'
          ? b.netAvoidedCo2eKg - a.netAvoidedCo2eKg
          : sortParam === 'cost'
            ? b.costSavedInr - a.costSavedInr
            : sortParam === 'rides'
              ? b.ridesOffered - a.ridesOffered
              : sortParam === 'rating'
                ? b.ratingAvg - a.ratingAvg
                : b.netFuelSavedLitres - a.netFuelSavedLitres
      ))
      .map((row, index) => ({ ...row, rank: index + 1 }));
    const summaryRows = orgParam ? commuters : organizations;
    const ridesOffered = summaryRows.reduce((sum, row) => sum + row.ridesOffered, 0);
    const ridesCompleted = summaryRows.reduce((sum, row) => sum + row.ridesCompleted, 0);
    const netFuelSavedLitres = summaryRows.reduce((sum, row) => sum + row.netFuelSavedLitres, 0);
    const netAvoidedCo2eKg = summaryRows.reduce((sum, row) => sum + row.netAvoidedCo2eKg, 0);
    const costSavedInr = summaryRows.reduce((sum, row) => sum + row.costSavedInr, 0);
    payload = {
      scope: { type: orgParam ? 'organization' : 'platform', organizationId: orgParam || null },
      sort: sortParam,
      labels: {
        fuel: 'Estimated fuel saved',
        co2e: 'Estimated CO2e avoided',
        cost: 'Estimated cost saved',
        rides: 'Rides offered',
        rating: 'Driver rating',
      },
      summary: {
        ridesOffered,
        ridesCompleted,
        netFuelSavedLitres,
        netAvoidedCo2eKg,
        costSavedInr,
      },
      organizations: orgParam ? [] : organizations,
      commuters,
    };
  } else if (cleanPath === '/api/health') {
    payload = { privileged: true };
  } else if (cleanPath === '/api/system/health') {
    payload = {
      scope: { type: orgParam ? 'organization' : 'platform', organizationId: orgParam || null },
      window: { start: '2026-11-23T05:30:00Z', end: '2026-11-23T06:30:00Z', minutes: 60 },
      availability: { process: 'healthy', database: 'demo' },
      measured: true,
    };
  } else if (cleanPath === '/api/driver-verifications' && method === 'GET') {
    const verifications = orgParam
      ? DEMO_VERIFICATIONS.filter((v) => v.organizationId === orgParam)
      : DEMO_VERIFICATIONS;
    payload = {
      rows: verifications,
      total: verifications.length,
    };
  } else if (cleanPath.startsWith('/api/driver-verifications/') && method === 'PATCH') {
    const verificationId = cleanPath.split('/').pop();
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const item = DEMO_VERIFICATIONS.find((v) => v.id === verificationId);
    if (item && body.status) {
      item.status = body.status;
      item.notes = body.notes ?? item.notes;
      item.updatedAt = new Date().toISOString();
      if (body.status === 'verified') item.verifiedAt = new Date().toISOString();
    }
    payload = item ?? {};
  } else if (cleanPath.startsWith('/api/export/')) {
    const exportType = cleanPath.replace('/api/export/', '');
    if (exportType === 'bookings') {
      const visibleBookings = orgParam
        ? DEMO_BOOKINGS.filter((b) => b.organization_id === orgParam)
        : DEMO_BOOKINGS;
      const lines = ['Passenger,Ride,Organization,Status', ...visibleBookings.map((b) => `${b.passenger},${b.ride},${b.org},${b.status}`)];
      return new Response(lines.join('\n'), {
        status: 200,
        headers: { 'Content-Type': 'text/csv' },
      });
    }
    const visibleMembers = orgParam
      ? DEMO_MEMBERS.filter((m) => m.organization_id === orgParam)
      : DEMO_MEMBERS;
    const lines = ['Name,Email,Organization,Status', ...visibleMembers.map((m) => `${m.name},${m.email},${m.org},${m.status}`)];
    return new Response(lines.join('\n'), {
      status: 200,
      headers: { 'Content-Type': 'text/csv' },
    });
  } else if (cleanPath === '/api/admin/auth/login') {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidOrgEmail(email)) {
      return jsonResponse({ error: getOrgEmailError() }, 400, requestId, path, startedAt);
    }
    payload = { session: { access_token: 'demo-token', refresh_token: 'demo-refresh' } };
  } else if (cleanPath === '/api/auth/redeem' && method === 'POST') {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidOrgEmail(email)) {
      return jsonResponse({ error: getOrgEmailError() }, 400, requestId, path, startedAt);
    }
    payload = { redeemed: true };
  }

  return jsonResponse(payload, status, requestId, path, startedAt);
}

export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await api(path, init);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(payload.error || 'Request failed.', response.status);
  }
  return payload as T;
}
