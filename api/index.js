import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import https from 'node:https';
import { createClient } from '@supabase/supabase-js';

import {
  analytics,
  isUuid,
  mapAdmin,
  mapBooking,
  mapProfile,
  mapReport,
  mapRide,
  mapSettings,
  organizationStats,
  organizationStatus,
  parseCoordinate,
  scopedOrg,
} from './map.js';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!supabaseUrl || !serviceKey || serviceKey === 'your-service-role-key') {
  console.error(
    'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. On Render, add both under Environment.',
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

if (new URL(supabaseUrl).hostname.endsWith('onrender.com')) {
  console.error('SUPABASE_URL on the API must be the Supabase project URL, not the Render URL.');
  process.exit(1);
}

const PROXY_PREFIXES = ['/rest', '/auth', '/storage', '/realtime', '/functions'];

function proxySupabase(req, res) {
  const target = new URL(supabaseUrl);
  const headers = { ...req.headers, host: target.host };
  const upstream = https.request(
    {
      hostname: target.hostname,
      port: 443,
      method: req.method,
      path: req.originalUrl,
      headers,
    },
    (proxied) => {
      res.writeHead(proxied.statusCode || 502, proxied.headers);
      proxied.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.status(502).json({ error: 'Supabase is unavailable.' });
  });
  req.pipe(upstream);
}

const origins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
app.use(cors({ origin: origins.length > 0 ? origins : true }));
for (const prefix of PROXY_PREFIXES) {
  app.use(prefix, proxySupabase);
}
app.use(express.json());

function unwrap(result) {
  if (result.error) throw result.error;
  return result.data;
}

const route = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'Request failed' });
    }
  }
};

async function requireAdmin(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const roleRow = unwrap(
      await supabase.from('user_roles').select('role').eq('user_id', data.user.id).maybeSingle(),
    );
    const role = roleRow?.role ?? 'user';
    if (role !== 'admin' && role !== 'moderator') {
      res.status(403).json({
        error: 'This account is not an admin. Add a user_roles row with role admin or moderator.',
      });
      return;
    }
    const profile = unwrap(
      await supabase
        .from('profiles')
        .select('organization_id')
        .eq('id', data.user.id)
        .maybeSingle(),
    );
    req.admin = {
      id: data.user.id,
      role,
      organizationId: profile?.organization_id ?? null,
    };
    next();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: err.message || 'Request failed' });
  }
}

function health(_req, res) {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
}

app.get('/', health);
app.get('/health', health);
app.get('/api/health', health);

app.use('/api', (req, res, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  return requireAdmin(req, res, next);
});

function adminOnly(req, res) {
  if (req.admin?.role === 'admin') return true;
  res.status(403).json({ error: 'Admin access required.' });
  return false;
}

const RIDE_SELECT = `
  id, start_label, end_label, departure_time, seats_available, status, organization_id, created_at,
  driver:profiles!driver_id(full_name),
  organization:organizations(name),
  requests:ride_requests(status)
`;

const BOOKING_SELECT = `
  id, status, created_at,
  rider:profiles!rider_id(full_name),
  ride:rides!inner(
    start_label, end_label, departure_time, organization_id,
    driver:profiles!driver_id(full_name),
    organization:organizations(name)
  )
`;

function queryOrg(req) {
  const value = req.query.org;
  return Array.isArray(value) ? value[0] : value;
}

app.get(
  '/api/me',
  route(async (req, res) => {
    const profile = unwrap(
      await supabase
        .from('profiles')
        .select('full_name, email, organization_id')
        .eq('id', req.admin.id)
        .maybeSingle(),
    );
    res.json({
      id: req.admin.id,
      role: req.admin.role,
      organizationId: req.admin.organizationId,
      name: profile?.full_name || profile?.email || 'Admin',
      email: profile?.email || '',
    });
  }),
);

app.get(
  '/api/organizations',
  route(async (req, res) => {
    const [orgs, profiles, roles, rides, requests] = await Promise.all([
      supabase.from('organizations').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, organization_id'),
      supabase.from('user_roles').select('user_id, role'),
      supabase.from('rides').select('id, organization_id, status'),
      supabase.from('ride_requests').select('ride_id'),
    ]);
    const orgId = scopedOrg(req.admin, queryOrg(req));
    const stats = organizationStats(
      unwrap(orgs) ?? [],
      unwrap(profiles) ?? [],
      unwrap(roles) ?? [],
      unwrap(rides) ?? [],
      unwrap(requests) ?? [],
    );
    res.json(orgId ? stats.filter((org) => org.id === orgId) : stats);
  }),
);

app.post(
  '/api/organizations',
  route(async (req, res) => {
    await createOrganization(req, res);
  }),
);
app.post(
  '/api/organizations/create',
  route(async (req, res) => {
    await createOrganization(req, res);
  }),
);

async function createOrganization(req, res) {
  if (!adminOnly(req, res)) return;
  const { name, transport_hub } = req.body ?? {};
  const status = organizationStatus(req.body?.status, 'active');
  const transportHubLat = parseCoordinate(req.body?.transport_hub_lat, -90, 90);
  const transportHubLng = parseCoordinate(req.body?.transport_hub_lng, -180, 180);
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    typeof transport_hub !== 'string' ||
    !transport_hub.trim() ||
    status == null ||
    transportHubLat == null ||
    transportHubLng == null
  ) {
    res.status(400).json({ error: 'Name, location, latitude, and longitude are required.' });
    return;
  }
  const data = unwrap(
    await supabase
      .from('organizations')
      .insert({
        name: name.trim(),
        status,
        transport_hub: transport_hub.trim(),
        transport_hub_lat: transportHubLat,
        transport_hub_lng: transportHubLng,
        config: { location: transport_hub.trim() },
      })
      .select()
      .single(),
  );
  res.status(201).json(data);
}

app.put(
  '/api/organizations/:id',
  route(async (req, res) => {
    if (!adminOnly(req, res)) return;
    if (!isUuid(req.params.id)) {
      res.status(400).json({ error: 'Organization id is invalid.' });
      return;
    }
    const patch = {};
    if (req.body?.status != null) {
      const status = organizationStatus(req.body.status, null);
      if (!status) {
        res.status(400).json({ error: 'Status must be active, inactive, suspended, or banned.' });
        return;
      }
      patch.status = status;
    }
    if (req.body?.config && typeof req.body.config === 'object' && !Array.isArray(req.body.config)) {
      patch.config = req.body.config;
    }
    if (Object.keys(patch).length === 0) {
      res.status(400).json({ error: 'Nothing to update.' });
      return;
    }
    const data = unwrap(
      await supabase
        .from('organizations')
        .update(patch)
        .eq('id', req.params.id)
        .select()
        .single(),
    );
    res.json(data);
  }),
);

app.get(
  '/api/profiles',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('profiles')
      .select(
        'id, full_name, email, phone, role_hint, account_status, organization_id, organization:organizations(name), user_role:user_roles(role)',
      )
      .order('created_at', { ascending: false });
    if (orgId) query = query.eq('organization_id', orgId);
    const rows = unwrap(await query) ?? [];
    res.json(rows.map(mapProfile));
  }),
);

app.post(
  '/api/profiles',
  route(async (req, res) => {
    const { full_name, email, phone } = req.body ?? {};
    const name = typeof full_name === 'string' ? full_name.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const requestedOrg = typeof req.body?.organization_id === 'string' ? req.body.organization_id.trim() : '';
    const organizationId = req.admin.role === 'admin' ? requestedOrg : req.admin.organizationId;
    if (!name || !normalizedEmail || !organizationId) {
      res.status(400).json({ error: 'Name, email, and organization are required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const organization = unwrap(
      await supabase.from('organizations').select('id').eq('id', organizationId).maybeSingle(),
    );
    if (!organization) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }

    const created = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      email_confirm: true,
      user_metadata: { full_name: name, account_status: 'invited' },
    });
    if (created.error || !created.data.user) {
      const status = created.error?.status === 422 ? 409 : 400;
      res.status(status).json({ error: created.error?.message || 'Could not create user.' });
      return;
    }

    const userId = created.data.user.id;
    try {
      const data = unwrap(
        await supabase
          .from('profiles')
          .update({
            full_name: name,
            phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
            organization_id: organizationId,
          })
          .eq('id', userId)
          .select(
            'id, full_name, email, phone, role_hint, account_status, organization_id, organization:organizations(name), user_role:user_roles(role)',
          )
          .single(),
      );
      res.status(201).json(mapProfile(data));
    } catch (err) {
      await supabase.auth.admin.deleteUser(userId);
      throw err;
    }
  }),
);

app.get(
  '/api/rides',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase.from('rides').select(RIDE_SELECT).order('departure_time', { ascending: false });
    if (orgId) query = query.eq('organization_id', orgId);
    const rows = unwrap(await query) ?? [];
    res.json(rows.map(mapRide));
  }),
);

app.get(
  '/api/bookings',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('ride_requests')
      .select(BOOKING_SELECT)
      .order('created_at', { ascending: false });
    if (orgId) query = query.eq('ride.organization_id', orgId);
    const rows = unwrap(await query) ?? [];
    res.json(rows.map(mapBooking));
  }),
);

app.get(
  '/api/reports',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('reports')
      .select(
        `id, reason, details, status, created_at,
         reporter:profiles!reporter_id!inner(full_name, organization_id, organization:organizations(name)),
         target:profiles!reported_user_id(full_name)`,
      )
      .order('created_at', { ascending: false });
    if (orgId) query = query.eq('reporter.organization_id', orgId);
    const rows = unwrap(await query) ?? [];
    res.json(rows.map(mapReport));
  }),
);

app.get(
  '/api/admins',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('user_roles')
      .select(
        `role, updated_at,
         profile:profiles!inner(id, full_name, email, account_status, organization_id, created_at, organization:organizations(name))`,
      )
      .in('role', ['admin', 'moderator']);
    if (orgId) query = query.eq('profile.organization_id', orgId);
    const rows = unwrap(await query) ?? [];
    res.json(rows.map(mapAdmin));
  }),
);

app.get(
  '/api/analytics',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    const [orgs, rides, profiles, requests] = await Promise.all([
      supabase.from('organizations').select('id, name'),
      supabase.from('rides').select('id, organization_id, status, created_at, departure_time'),
      supabase.from('profiles').select('id, organization_id, created_at'),
      supabase.from('ride_requests').select('ride_id, created_at'),
    ]);
    const orgRows = (unwrap(orgs) ?? []).filter((org) => !orgId || org.id === orgId);
    const rideRows = (unwrap(rides) ?? []).filter((ride) => !orgId || ride.organization_id === orgId);
    const rideIds = new Set(rideRows.map((ride) => ride.id));
    const profileRows = (unwrap(profiles) ?? []).filter(
      (profile) => !orgId || profile.organization_id === orgId,
    );
    const requestRows = (unwrap(requests) ?? []).filter((request) =>
      orgId ? rideIds.has(request.ride_id) : true,
    );
    res.json(analytics({ orgs: orgRows, rides: rideRows, profiles: profileRows, requests: requestRows }));
  }),
);

async function platformSettings(req, res) {
  if (!adminOnly(req, res)) return;
  const rows = unwrap(await supabase.from('pilot_config').select('key, value')) ?? [];
  res.json(mapSettings(rows));
}

app.get('/api/platform/settings', route(platformSettings));
app.get('/api/platform/:scope/settings', route(platformSettings));

app.get(
  '/api/platform/audit-logs',
  route(async (req, res) => {
    if (!adminOnly(req, res)) return;
    const rows =
      unwrap(
        await supabase
          .from('admin_audit_logs')
          .select('id, action, created_at, actor_id, actor:profiles!actor_id(full_name)')
          .order('created_at', { ascending: false })
          .limit(100),
      ) ?? [];
    res.json(rows.map((row) => ({ ...row, status: 'Success' })));
  }),
);

app.use((err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON.' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Request failed' });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

const port = Number(process.env.PORT) || 4000;
const server = app.listen(port, '0.0.0.0', () => {
  console.warn(`RideLoop API listening on ${port}`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
