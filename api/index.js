import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

import {
  analytics,
  isUuid,
  mapAdmin,
  mapBooking,
  mapProfile,
  mapReport,
  mapRide,
  reportDecision,
  mapSettings,
  organizationStats,
  organizationStatus,
  pageWindow,
  parseCoordinate,
  scopedOrg,
  toCsv,
} from './map.js';
import {
  createMember,
  createMembersBulk,
  adminLoginAllowed,
  listInvitations,
  lookupInvitation,
  normalizeEmail,
  completeOrgAdminPassword,
  redeemInvitation,
  validEmail,
} from './members.js';
import {
  UNATTRIBUTED,
  categoryFor,
  createCollector,
  incidentsFor,
  mergeRows,
  organizationRows,
  shouldMeasure,
  summarize,
  windowMinutes,
} from './metrics.js';
import { registerMobileRoutes, validateAuthContact } from './mobile.js';
import { registerMapGateway } from './maps-gateway.js';
import { createSupabaseProxy, PROXY_PREFIXES } from './supabase-gateway.js';
import { aggregateGreenImpact } from './impact.js';
import { ensureImpactRecords } from './impact-service.js';
import { buildLeaderboard, LEADERBOARD_SORTS, PETROL_INR_PER_LITRE } from './leaderboard.js';
import { createRideNotificationWorker } from './ride-worker.js';
import { instrumentedFetch, performanceLoggingEnabled } from './performance.js';
import {
  adminOpenAccessEnabled,
  corsOriginDelegate,
  createRateLimiter,
  driverDocumentPath,
  emailFingerprint,
  logSecurityEvent,
  securityHeaders,
  sessionTokens,
} from './security.js';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '.env') });

const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
if (
  !supabaseUrl ||
  !serviceKey ||
  serviceKey === 'your-service-role-key' ||
  !anonKey ||
  anonKey === 'your-anon-key'
) {
  console.error(
    'Set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY. ' +
      'On Render, add all three under Environment.',
  );
  process.exit(1);
}

function keyRole(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return payload.role || '';
  } catch {
    return '';
  }
}

if (keyRole(serviceKey) !== 'service_role') {
  console.error(
    'SUPABASE_SERVICE_ROLE_KEY is not a service_role key. Admin data calls stay behind row security until the service_role key from Supabase Project Settings → API is set in api/.env only.',
  );
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: instrumentedFetch },
});
// This client is intentionally public/ephemeral. It is used only for OTP
// operations; the service-role client above never leaves this server process.
const publicAuth = createClient(supabaseUrl, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: instrumentedFetch },
});

if (new URL(supabaseUrl).hostname.endsWith('onrender.com')) {
  console.error('SUPABASE_URL on the API must be the Supabase project URL, not the Render URL.');
  process.exit(1);
}

const supabaseProxy = createSupabaseProxy({
  supabaseUrl,
  anonKey,
  serviceKey,
  log: logSecurityEvent,
});

const origins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const collector = createCollector();
const orgCache = new Map();

function bearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

async function organizationForToken(token) {
  const hash = createHash('sha256').update(token).digest('hex');
  const cached = orgCache.get(hash);
  if (cached && cached.expires > Date.now()) return cached.organizationId;
  const { data, error } = await supabase.auth.getUser(token);
  let organizationId = null;
  if (!error && data.user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('organization_id')
      .eq('id', data.user.id)
      .maybeSingle();
    organizationId = profile?.organization_id ?? null;
  }
  orgCache.set(hash, { organizationId, expires: Date.now() + 5 * 60 * 1000 });
  return organizationId;
}

app.use((req, res, next) => {
  const suppliedRequestId =
    typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
  const requestId = /^[A-Za-z0-9._:-]{1,100}$/.test(suppliedRequestId)
    ? suppliedRequestId
    : randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const path = req.originalUrl.split('?')[0];
    if (ms >= 500) {
      console.info(
        JSON.stringify({
          event: 'api.request.slow',
          requestId,
          path,
          method: req.method,
          status: res.statusCode,
          ms: Number(ms.toFixed(1)),
        }),
      );
    }
    if (performanceLoggingEnabled()) {
      console.info(
        JSON.stringify({
          event: 'performance.api.request',
          requestId,
          path,
          method: req.method,
          status: res.statusCode,
          durationMs: Number(ms.toFixed(1)),
        }),
      );
    }
    if (!shouldMeasure(req.originalUrl)) return;
    const sample = {
      at: Date.now(),
      path,
      category: categoryFor(req.originalUrl),
      status: res.statusCode,
      ms,
      organizationId: req.metricsOrg || null,
    };
    const token = sample.organizationId ? '' : bearerToken(req);
    if (!token) {
      collector.add(sample);
      return;
    }
    organizationForToken(token)
      .then((organizationId) => {
        sample.organizationId = organizationId;
        collector.add(sample);
      })
      .catch(() => collector.add(sample));
  });
  next();
});
app.use(securityHeaders);
app.use(
  cors({
    origin: corsOriginDelegate(origins, { production: process.env.NODE_ENV === 'production' }),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept',
      'X-Request-ID',
      'apikey',
      'prefer',
      'accept-profile',
      'content-profile',
      'x-client-info',
      'x-supabase-api-version',
      'x-upsert',
      'x-retry-count',
      'range',
    ],
    exposedHeaders: ['content-range', 'x-supabase-api-version'],
    maxAge: 600,
  }),
);
for (const prefix of PROXY_PREFIXES) {
  app.use(prefix, supabaseProxy.middleware);
}
if (process.env.ADMIN_OPEN_ACCESS === 'true' && !adminOpenAccessEnabled()) {
  console.warn('ADMIN_OPEN_ACCESS is ignored unless NODE_ENV=development.');
}
// Short PCM turns have a narrowly scoped body limit; other API limits are unchanged.
app.use('/api/mobile/rides/:id/translator', express.json({ limit: '280kb' }));
app.use(express.json({ limit: '100kb' }));
app.use((error, req, res, next) => {
  if (req.path.startsWith('/api/mobile/assistant') || req.path.includes('/translator')) {
    if (error?.type === 'entity.too.large' || error instanceof SyntaxError) {
      res.status(error?.type === 'entity.too.large' ? 413 : 400).json({ error: 'The AI request is too large or invalid. Please send a shorter message or recording.' });
      return;
    }
  }
  next(error);
});

function unwrap(result) {
  if (result.error) throw result.error;
  return result.data;
}

function isMissingRpcFunctionError(error) {
  return Boolean(
    error &&
    (error.code === 'PGRST202' ||
      /function .*admin_organization_stats.*not found/i.test(error.message ?? '')),
  );
}

const route = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Request failed' });
    }
  }
};

async function requireAdmin(req, res, next) {
  const requestPath = req.path || '';
  if (requestPath === '/mobile' || requestPath.startsWith('/mobile/')) {
    next();
    return;
  }

  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token && adminOpenAccessEnabled()) {
      const { data } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'admin')
        .limit(1);
      req.admin = {
        id: data?.[0]?.user_id ?? null,
        role: 'admin',
        organizationId: null,
      };
      next();
      return;
    }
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
        error: 'This account is not an admin or organization admin.',
      });
      return;
    }
    const profile = unwrap(
      await supabase
        .from('profiles')
        .select('organization_id, account_status')
        .eq('id', data.user.id)
        .maybeSingle(),
    );
    if (profile?.account_status === 'suspended' || profile?.account_status === 'banned') {
      res.status(403).json({ error: 'This account is disabled.' });
      return;
    }
    req.admin = {
      id: data.user.id,
      role,
      organizationId: profile?.organization_id ?? null,
    };
    if (role === 'moderator' && profile?.organization_id) req.metricsOrg = profile.organization_id;
    next();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: 'Request failed' });
  }
}

function health(_req, res) {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
}

let databaseStateCache = null;
let databaseStatePending = null;

async function databaseState() {
  if (databaseStateCache && databaseStateCache.expiresAt > Date.now()) {
    return databaseStateCache.value;
  }
  if (databaseStatePending) return databaseStatePending;

  const query = supabase.from('organizations').select('id').limit(1);
  const timeout = new Promise((resolve) => setTimeout(() => resolve('down'), 2000));
  databaseStatePending = Promise.race([query.then(({ error }) => (error ? 'down' : 'up')), timeout])
    .catch(() => 'down')
    .then((value) => {
      databaseStateCache = { value, expiresAt: Date.now() + 5000 };
      return value;
    })
    .finally(() => {
      databaseStatePending = null;
    });
  return databaseStatePending;
}

const authRateLimit = createRateLimiter({
  limit: 10,
  windowMs: 15 * 60 * 1000,
  name: 'auth',
});

app.get('/', health);
app.get('/health', health);
app.get('/api/health', health);
app.get(
  '/api/health/ready',
  route(async (_req, res) => {
    const database = await databaseState();
    if (database !== 'up') {
      res.status(503).json({ ready: false });
      return;
    }
    res.json({ ready: true });
  }),
);

app.post(
  '/api/auth/lookup',
  authRateLimit,
  route(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!validEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    res.json(await lookupInvitation(supabase, email));
  }),
);

app.post(
  '/api/auth/org-admin/password',
  authRateLimit,
  route(async (req, res) => {
    const result = await completeOrgAdminPassword(
      supabase,
      req.body?.email,
      req.body?.token,
      req.body?.password,
    );
    if (result.error) {
      res.status(result.status || 400).json({ error: result.error });
      return;
    }
    res.json(result);
  }),
);

app.post(
  '/api/auth/redeem',
  authRateLimit,
  route(async (req, res) => {
    const result = await redeemInvitation(
      supabase,
      normalizeEmail(req.body?.email),
      req.body?.code,
    );
    if (result.error) {
      res.status(result.status || 400).json({ error: result.error });
      return;
    }
    res.json(result);
  }),
);

function allowedEmailRedirect(value) {
  if (!value) return { error: 'Redirect URL is required.' };

  let redirect;
  try {
    redirect = new URL(String(value));
  } catch {
    return { error: 'Redirect URL is invalid.' };
  }

  let configuredOrigin;
  try {
    configuredOrigin = new URL(process.env.WEB_APP_URL || '').origin;
  } catch {
    return { status: 500, error: 'WEB_APP_URL must be configured for admin email links.' };
  }

  if (!['http:', 'https:'].includes(redirect.protocol) || redirect.origin !== configuredOrigin) {
    return { error: 'Redirect URL is not allowed.' };
  }
  return { value: redirect.toString() };
}

app.post(
  '/api/admin/auth/login',
  authRateLimit,
  route(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!validEmail(email) || password.length < 1) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const adminAuth = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await adminAuth.auth.signInWithPassword({ email, password });
    if (error || !data?.user || !data?.session) {
      logSecurityEvent('auth.login.failure', { email: emailFingerprint(email) });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!(await adminLoginAllowed(supabase, email))) {
      await supabase.auth.admin.signOut(data.session.access_token, 'local');
      logSecurityEvent('auth.login.denied', { email: emailFingerprint(email) });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const session = sessionTokens(data.session);
    if (!session) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    logSecurityEvent('auth.login.success', { email: emailFingerprint(email) });
    res.json({ session });
  }),
);

app.post(
  '/api/auth/otp',
  authRateLimit,
  route(async (req, res) => {
    const validation = validateAuthContact(req.body?.channel, req.body?.contact);
    if (validation.error) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const options = { shouldCreateUser: true };
    if (req.body.channel === 'email' && req.body?.redirectTo) {
      const redirect = allowedEmailRedirect(req.body.redirectTo);
      if (redirect.error) {
        res.status(redirect.status || 400).json({ error: redirect.error });
        return;
      }
      options.emailRedirectTo = redirect.value;
    }
    const payload =
      req.body.channel === 'email'
        ? { email: validation.value, options }
        : { phone: validation.value, options };
    const { error } = await publicAuth.auth.signInWithOtp(payload);
    if (error) {
      logSecurityEvent('auth.otp.failure', { channel: req.body?.channel === 'phone' ? 'phone' : 'email' });
      res.status(400).json({ error: 'Could not send the verification code.' });
      return;
    }
    res.json({ sent: true });
  }),
);

app.post(
  '/api/auth/verify',
  authRateLimit,
  route(async (req, res) => {
    const validation = validateAuthContact(req.body?.channel, req.body?.contact);
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (validation.error) {
      res.status(400).json({ error: validation.error });
      return;
    }
    if (!/^\d{4,20}$/.test(token)) {
      res.status(400).json({ error: 'Enter a valid verification code.' });
      return;
    }
    const payload =
      req.body.channel === 'email'
        ? { email: validation.value, token, type: 'email' }
        : { phone: validation.value, token, type: 'sms' };
    const { data, error } = await publicAuth.auth.verifyOtp(payload);
    const session = sessionTokens(data?.session);
    if (error || !data?.user || !session) {
      logSecurityEvent('auth.otp.verify_failure', {
        channel: req.body?.channel === 'phone' ? 'phone' : 'email',
      });
      res.status(400).json({ error: 'The verification code is invalid or expired.' });
      return;
    }
    res.json({ session });
  }),
);

registerMapGateway(app, { env: process.env, createRateLimiter });
registerMobileRoutes(app, { supabase, serviceSupabase: supabase, supabaseUrl, anonKey });

app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/health/ready') {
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

function verificationAdminOnly(req, res) {
  if (req.admin?.role === 'admin' || req.admin?.role === 'moderator') return true;
  res.status(403).json({ error: 'Admin or organization-admin access required.' });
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

async function sendPage(res, query, mapRow, req) {
  const { limit, offset } = pageWindow(req.query);
  const { data, error, count } = await query.range(offset, offset + limit - 1);
  if (error) throw error;
  res.json({ rows: await Promise.all((data ?? []).map((row) => mapRow(row))), total: count ?? 0 });
}

async function countRows(query) {
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

app.get(
  '/api/me',
  route(async (req, res) => {
    const profile = unwrap(
      await supabase
        .from('profiles')
        .select('full_name, email, organization_id, account_status')
        .eq('id', req.admin.id)
        .maybeSingle(),
    );
    let lastSignIn = null;
    if (req.admin.id) {
      const { data: authUser } = await supabase.auth.admin.getUserById(req.admin.id);
      lastSignIn = authUser?.user?.last_sign_in_at ?? null;
    }
    res.json({
      id: req.admin.id,
      role: req.admin.role,
      organizationId: req.admin.organizationId,
      name: profile?.full_name || profile?.email || 'Admin',
      email: profile?.email || '',
      accountStatus: profile?.account_status || 'active',
      lastSignIn,
    });
  }),
);

app.get(
  '/api/organizations',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    const { limit, offset } = pageWindow(req.query);
    const aggregated = await supabase.rpc('admin_organization_stats', {
      p_organization_id: orgId,
    });
    if (!aggregated.error) {
      const rows = (aggregated.data ?? []).map((row) => ({
        ...row,
        activeRides: Number(row.active_rides ?? 0),
        users: Number(row.users ?? 0),
        admins: Number(row.admins ?? 0),
        bookings: Number(row.bookings ?? 0),
        logoUrl: row.logo_url ?? null,
        created: row.created_at,
        lastActivity: row.updated_at,
      }));
      res.json({ rows: rows.slice(offset, offset + limit), total: rows.length });
      return;
    }
    if (!isMissingRpcFunctionError(aggregated.error)) throw aggregated.error;

    const [orgs, profiles, roles, rides, requests] = await Promise.all([
      supabase.from('organizations').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, organization_id'),
      supabase.from('user_roles').select('user_id, role'),
      supabase.from('rides').select('id, organization_id, status'),
      supabase.from('ride_requests').select('ride_id'),
    ]);
    const stats = organizationStats(
      unwrap(orgs) ?? [],
      unwrap(profiles) ?? [],
      unwrap(roles) ?? [],
      unwrap(rides) ?? [],
      unwrap(requests) ?? [],
    );
    const visible = orgId ? stats.filter((org) => org.id === orgId) : stats;
    res.json({
      rows: visible.slice(offset, offset + limit).map((row) => ({
        ...row,
        logoUrl: row.logo_url ?? null,
      })),
      total: visible.length,
    });
  }),
);

app.get(
  '/api/summary',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let profiles = supabase.from('profiles').select('id', { count: 'exact', head: true });
    let rides = supabase.from('rides').select('id', { count: 'exact', head: true });
    let activeRides = supabase
      .from('rides')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active');
    let bookings = supabase
      .from('ride_requests')
      .select('id, ride:rides!inner(organization_id)', { count: 'exact', head: true });
    let orgs = supabase.from('organizations').select('id', { count: 'exact', head: true });
    if (orgId) {
      profiles = profiles.eq('organization_id', orgId);
      rides = rides.eq('organization_id', orgId);
      activeRides = activeRides.eq('organization_id', orgId);
      bookings = bookings.eq('ride.organization_id', orgId);
      orgs = orgs.eq('id', orgId);
    }
    const [invitations, organizations, members, rideCount, activeRideCount, bookingCount] =
      await Promise.all([
        listInvitations(supabase, orgId),
        countRows(orgs),
        countRows(profiles),
        countRows(rides),
        countRows(activeRides),
        countRows(bookings),
      ]);
    res.json({
      organizations,
      members,
      rides: rideCount,
      activeRides: activeRideCount,
      bookings: bookingCount,
      pendingInvitations: invitations.filter((row) => row.status === 'pending').length,
    });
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

function organizationLogoUrl(value, fallback) {
  if (value === undefined) return fallback;
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  if (typeof value !== 'string' || value.length > 2000) return undefined;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

async function createOrganization(req, res) {
  if (!adminOnly(req, res)) return;
  const { name, transport_hub } = req.body ?? {};
  const logoUrl = organizationLogoUrl(req.body?.logo_url, null);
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
  if (logoUrl === undefined) {
    res.status(400).json({ error: 'Organization logo URL must be a valid http(s) URL.' });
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
        logo_url: logoUrl,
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
    if (
      req.admin?.role !== 'admin' &&
      req.admin?.role !== 'moderator'
    ) {
      res.status(403).json({ error: 'Admin or organization-admin access required.' });
      return;
    }
    if (!isUuid(req.params.id)) {
      res.status(400).json({ error: 'Organization id is invalid.' });
      return;
    }
    const patch = {};
    if (req.admin.role !== 'admin' && req.admin.organizationId !== req.params.id) {
      res.status(403).json({ error: 'This organization is outside your scope.' });
      return;
    }
    if (req.admin.role === 'admin' && req.body?.status != null) {
      const status = organizationStatus(req.body.status, null);
      if (!status) {
        res.status(400).json({ error: 'Status must be active, inactive, suspended, or banned.' });
        return;
      }
      patch.status = status;
    }
    if (req.admin.role === 'admin' && typeof req.body?.name === 'string' && req.body.name.trim())
      patch.name = req.body.name.trim();
    const logoUrl = organizationLogoUrl(req.body?.logo_url, undefined);
    if (logoUrl === undefined && req.body?.logo_url !== undefined) {
      res.status(400).json({ error: 'Organization logo must be a valid image URL.' });
      return;
    }
    if (logoUrl !== undefined) patch.logo_url = logoUrl;
    if (req.admin.role === 'admin' && typeof req.body?.transport_hub === 'string' && req.body.transport_hub.trim()) {
      patch.transport_hub = req.body.transport_hub.trim();
    }
    if (
      req.body?.config &&
      typeof req.body.config === 'object' &&
      !Array.isArray(req.body.config)
    ) {
      patch.config = req.body.config;
    }
    if (Object.keys(patch).length === 0) {
      res.status(400).json({ error: 'Nothing to update.' });
      return;
    }

    const data = unwrap(
      await supabase.from('organizations').update(patch).eq('id', req.params.id).select().single(),
    );
    res.json(data);
  }),
);

function organizationAdminScope(req, id) {
  if (!isUuid(id)) return { error: 'Organization id is invalid.', status: 400 };
  if (req.admin.role !== 'admin' && req.admin.organizationId !== id) {
    return { error: 'This organization is outside your scope.', status: 403 };
  }
  return { organizationId: id };
}

app.get(
  '/api/organizations/:id/mobility-config',
  route(async (req, res) => {
    const scope = organizationAdminScope(req, req.params.id);
    if (scope.error) {
      res.status(scope.status).json({ error: scope.error });
      return;
    }
    const config = unwrap(
      await supabase
        .from('organization_mobility_config')
        .select('*')
        .eq('organization_id', scope.organizationId)
        .maybeSingle(),
    );
    res.json(config ?? { organization_id: scope.organizationId });
  }),
);

app.patch(
  '/api/organizations/:id/mobility-config',
  route(async (req, res) => {
    const scope = organizationAdminScope(req, req.params.id);
    if (scope.error) {
      res.status(scope.status).json({ error: scope.error });
      return;
    }
    const patch = {};
    for (const key of ['timezone', 'locale', 'distance_unit', 'currency']) {
      if (typeof req.body?.[key] === 'string' && req.body[key].trim())
        patch[key] = req.body[key].trim();
    }
    for (const key of [
      'matching_weights',
      'direction_rules',
      'allowed_vehicle_categories',
      'cancellation_policy',
      'ride_notification_config',
      'green_factors',
      'languages',
    ]) {
      if (req.body?.[key] && typeof req.body[key] === 'object' && !Array.isArray(req.body[key])) {
        patch[key] = req.body[key];
      }
    }
    if (Array.isArray(req.body?.allowed_vehicle_categories)) {
      patch.allowed_vehicle_categories = req.body.allowed_vehicle_categories.filter(
        (value) => typeof value === 'string' && /^[a-z][a-z0-9_-]{1,40}$/.test(value),
      );
    }
    if (Array.isArray(req.body?.languages)) {
      patch.languages = req.body.languages
        .filter((value) => typeof value === 'string')
        .slice(0, 10);
    }
    if (patch.distance_unit && !['km', 'mi'].includes(patch.distance_unit)) {
      res.status(400).json({ error: 'distance_unit must be km or mi.' });
      return;
    }
    if (Object.keys(patch).length === 0) {
      res.status(400).json({ error: 'No supported mobility settings were provided.' });
      return;
    }
    const data = unwrap(
      await supabase
        .from('organization_mobility_config')
        .upsert(
          { organization_id: scope.organizationId, ...patch },
          { onConflict: 'organization_id' },
        )
        .select('*')
        .single(),
    );
    if (req.admin.id) {
      const { error: auditError } = await supabase.from('admin_audit_logs').insert({
        actor_id: req.admin.id,
        action: 'mobility_config_update',
        target_type: 'organization',
        target_id: scope.organizationId,
        changes: patch,
      });
      if (auditError) throw auditError;
    }
    res.json(data);
  }),
);

app.get(
  '/api/organizations/:id/vehicle-categories',
  route(async (req, res) => {
    const scope = organizationAdminScope(req, req.params.id);
    if (scope.error) {
      res.status(scope.status).json({ error: scope.error });
      return;
    }
    const rows = unwrap(
      await supabase
        .from('vehicle_categories')
        .select('*')
        .eq('organization_id', scope.organizationId)
        .order('code'),
    );
    res.json({ rows });
  }),
);

app.put(
  '/api/organizations/:id/vehicle-categories/:code',
  route(async (req, res) => {
    const scope = organizationAdminScope(req, req.params.id);
    if (scope.error) {
      res.status(scope.status).json({ error: scope.error });
      return;
    }
    const code = String(req.params.code || '')
      .trim()
      .toLowerCase();
    const displayName =
      typeof req.body?.display_name === 'string' ? req.body.display_name.trim() : '';
    const capacity = Number(req.body?.passenger_capacity);
    if (
      !/^[a-z][a-z0-9_-]{1,40}$/.test(code) ||
      !displayName ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 8
    ) {
      res
        .status(400)
        .json({ error: 'Vehicle code, display name, and passenger capacity are required.' });
      return;
    }
    const data = unwrap(
      await supabase
        .from('vehicle_categories')
        .upsert(
          {
            organization_id: scope.organizationId,
            code,
            display_name: displayName,
            passenger_capacity: capacity,
            permitted: req.body?.permitted === true,
            verification_requirements: req.body?.verification_requirements ?? {},
            safety_rules: req.body?.safety_rules ?? {},
            jurisdiction:
              typeof req.body?.jurisdiction === 'string' ? req.body.jurisdiction.trim() : null,
          },
          { onConflict: 'organization_id,code' },
        )
        .select('*')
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
        { count: 'exact' },
      )
      .order('created_at', { ascending: false });
    if (orgId) query = query.eq('organization_id', orgId);
    await sendPage(res, query, mapProfile, req);
  }),
);

app.post(
  '/api/profiles',
  route(async (req, res) => {
    const result = await createMember(supabase, req.admin, req.body ?? {});
    if (result.error) {
      res.status(result.status || 400).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ...result.body, profile: mapProfile(result.body.profile) });
  }),
);

app.post(
  '/api/profiles/bulk',
  route(async (req, res) => {
    const result = await createMembersBulk(supabase, req.admin, req.body ?? {});
    if (result.error) {
      res.status(result.status || 400).json({ error: result.error, rows: result.details });
      return;
    }
    res.status(result.status).json(result.body);
  }),
);

app.patch(
  '/api/profiles/:id',
  route(async (req, res) => {
    if (!isUuid(req.params.id)) {
      res.status(400).json({ error: 'User id is invalid.' });
      return;
    }
    const allowed = new Set(['active', 'invited', 'suspended', 'banned']);
    const status = req.body?.account_status;
    if (!allowed.has(status)) {
      res.status(400).json({ error: 'Status must be active, invited, suspended, or banned.' });
      return;
    }
    let query = supabase
      .from('profiles')
      .update({ account_status: status })
      .eq('id', req.params.id);
    if (req.admin.role !== 'admin') {
      if (!req.admin.organizationId) {
        res.status(403).json({ error: 'Your account is not assigned to an organization.' });
        return;
      }
      query = query.eq('organization_id', req.admin.organizationId);
    }
    const { data, error } = await query.select('id, account_status').maybeSingle();
    if (error) throw error;
    if (!data) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json(data);
  }),
);

app.get(
  '/api/invitations',
  route(async (req, res) => {
    const all = await listInvitations(supabase, scopedOrg(req.admin, queryOrg(req)));
    const { limit, offset } = pageWindow(req.query);
    res.json({
      rows: all.slice(offset, offset + limit),
      total: all.length,
      truncated: all.length === 1000,
    });
  }),
);

app.get(
  '/api/rides',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('rides')
      .select(RIDE_SELECT, { count: 'exact' })
      .order('departure_time', { ascending: false });
    if (orgId) query = query.eq('organization_id', orgId);
    await sendPage(res, query, mapRide, req);
  }),
);

const OFFER_RIDE_DOCUMENT_TYPES = ['vehicle', 'insurance'];

function mapDriverVerification(row) {
  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.profile?.full_name ?? null,
    email: row.profile?.email ?? null,
    organizationId: row.profile?.organization_id ?? null,
    organizationName: row.profile?.organization?.name ?? null,
    verificationType: row.verification_type,
    status: row.status,
    isDevMock: Boolean(row.is_dev_mock),
    documentUrl: row.document_url ?? null,
    documentUrlBack: row.document_url_back ?? null,
    metadata: row.metadata ?? {},
    notes: row.notes ?? null,
    verifiedAt: row.verified_at ?? null,
    expiresAt: row.expires_at ?? null,
    updatedAt: row.updated_at,
  };
}

async function signedDriverDocumentUrl(value) {
  const objectPath = driverDocumentPath(value);
  if (!objectPath) return null;
  const { data, error } = await supabase.storage
    .from('driver-documents')
    .createSignedUrl(objectPath, 900);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

async function mapDriverVerificationSecure(row) {
  const mapped = mapDriverVerification(row);
  const [documentUrl, documentUrlBack] = await Promise.all([
    signedDriverDocumentUrl(mapped.documentUrl),
    signedDriverDocumentUrl(mapped.documentUrlBack),
  ]);
  return { ...mapped, documentUrl, documentUrlBack };
}

app.get(
  '/api/driver-verifications',
  route(async (req, res) => {
    if (!verificationAdminOnly(req, res)) return;
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('driver_verifications')
      .select(
        'id, user_id, verification_type, status, is_dev_mock, document_url, document_url_back, metadata, notes, verified_at, expires_at, updated_at, profile:profiles!driver_verifications_user_id_fkey(full_name, email, organization_id, organization:organizations(name))',
        { count: 'exact' },
      )
      .in('verification_type', OFFER_RIDE_DOCUMENT_TYPES)
      .order('updated_at', { ascending: false });
    if (orgId) query = query.eq('profile.organization_id', orgId);
    await sendPage(res, query, mapDriverVerificationSecure, req);
  }),
);

app.patch(
  '/api/driver-verifications/:id',
  route(async (req, res) => {
    if (!verificationAdminOnly(req, res)) return;
    if (!isUuid(req.params.id)) {
      res.status(400).json({ error: 'Verification id is invalid.' });
      return;
    }

    const decision = req.body?.status;
    if (!['verified', 'rejected', 'expired'].includes(decision)) {
      res.status(400).json({ error: 'Status must be verified, rejected, or expired.' });
      return;
    }

    const existing = unwrap(
      await supabase
        .from('driver_verifications')
        .select(
          'id, user_id, verification_type, status, document_url, document_url_back, metadata, profile:profiles!driver_verifications_user_id_fkey(organization_id)',
        )
        .eq('id', req.params.id)
        .in('verification_type', OFFER_RIDE_DOCUMENT_TYPES)
        .maybeSingle(),
    );
    if (!existing) {
      res.status(404).json({ error: 'Offer-a-ride document submission not found.' });
      return;
    }
    if (
      req.admin.role !== 'admin' &&
      (!req.admin.organizationId || existing.profile?.organization_id !== req.admin.organizationId)
    ) {
      res.status(403).json({ error: 'This submission is outside your organization scope.' });
      return;
    }
    if (decision === 'verified' && !existing.document_url) {
      res.status(400).json({ error: 'An uploaded document is required before approval.' });
      return;
    }

    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 2000) : null;
    const now = new Date().toISOString();
    const expiresAt =
      decision === 'verified'
        ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
        : decision === 'expired'
          ? now
          : null;
    const updated = unwrap(
      await supabase
        .from('driver_verifications')
        .update({
          status: decision,
          is_dev_mock: false,
          notes,
          verified_at: decision === 'verified' ? now : null,
          expires_at: expiresAt,
          reviewed_by: req.admin.id,
          updated_at: now,
        })
        .eq('id', req.params.id)
        .select(
          'id, user_id, verification_type, status, is_dev_mock, document_url, document_url_back, metadata, notes, verified_at, expires_at, updated_at, profile:profiles!driver_verifications_user_id_fkey(full_name, email, organization_id, organization:organizations(name))',
        )
        .single(),
    );

    if (req.admin.id) {
      const { error: auditError } = await supabase.from('admin_audit_logs').insert({
        actor_id: req.admin.id,
        action: 'driver_verification.reviewed',
        target_type: 'driver_verification',
        target_id: req.params.id,
        changes: {
          user_id: existing.user_id,
          verification_type: existing.verification_type,
          decision,
        },
        reason: notes,
      });
      if (auditError) throw auditError;
    }
    res.json(await mapDriverVerificationSecure(updated));
  }),
);

app.get(
  '/api/bookings',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('ride_requests')
      .select(BOOKING_SELECT, { count: 'exact' })
      .order('created_at', { ascending: false });
    if (orgId) query = query.eq('ride.organization_id', orgId);
    await sendPage(res, query, mapBooking, req);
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
        { count: 'exact' },
      )
      .order('created_at', { ascending: false });
    if (orgId) query = query.eq('reporter.organization_id', orgId);
    await sendPage(res, query, mapReport, req);
  }),
);

app.patch(
  '/api/reports/:id',
  route(async (req, res) => {
    if (!isUuid(req.params.id)) {
      res.status(400).json({ error: 'Report id is invalid.' });
      return;
    }
    const decision = reportDecision(req.body?.status);
    if (!decision) {
      res.status(400).json({ error: 'Status must be open, dismissed, or actioned.' });
      return;
    }
    if (!req.admin.id) {
      res.status(400).json({ error: 'A signed-in admin is required to update a report.' });
      return;
    }
    const existing = unwrap(
      await supabase
        .from('reports')
        .select('id, status, reporter:profiles!reporter_id!inner(organization_id)')
        .eq('id', req.params.id)
        .maybeSingle(),
    );
    if (!existing) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const reporterOrg = existing.reporter?.organization_id ?? null;
    if (req.admin.role !== 'admin') {
      if (!req.admin.organizationId || reporterOrg !== req.admin.organizationId) {
        res.status(403).json({ error: 'This report is outside your organization.' });
        return;
      }
    }
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : null;
    const updated = unwrap(
      await supabase
        .from('reports')
        .update(decision)
        .eq('id', req.params.id)
        .select(
          `id, reason, details, status, created_at,
           reporter:profiles!reporter_id!inner(full_name, organization_id, organization:organizations(name)),
           target:profiles!reported_user_id(full_name)`,
        )
        .maybeSingle(),
    );
    if (!updated) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const { error: auditError } = await supabase.from('admin_audit_logs').insert({
      actor_id: req.admin.id,
      action: 'report_status',
      target_type: 'report',
      target_id: req.params.id,
      changes: { from: existing.status, to: decision.status },
      reason: notes,
    });
    if (auditError) throw auditError;
    res.json(mapReport(updated));
  }),
);

app.get(
  '/api/no-show-disputes',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('no_show_disputes')
      .select(
        'id, ride_id, organization_id, opened_by, subject_user_id, status, evidence, reviewer_id, review_notes, created_at, resolved_at',
        { count: 'exact' },
      )
      .order('created_at', { ascending: false });
    if (orgId) query = query.eq('organization_id', orgId);
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      query = query.eq('status', req.query.status.trim());
    }
    await sendPage(res, query, (row) => row, req);
  }),
);

app.patch(
  '/api/no-show-disputes/:id',
  route(async (req, res) => {
    if (!isUuid(req.params.id)) {
      res.status(400).json({ error: 'No-show dispute id is invalid.' });
      return;
    }
    const allowed = new Set(['open', 'under_review', 'confirmed', 'dismissed', 'appealed']);
    const status = req.body?.status;
    if (!allowed.has(status)) {
      res.status(400).json({ error: 'Status is invalid.' });
      return;
    }
    const existing = unwrap(
      await supabase
        .from('no_show_disputes')
        .select('id, organization_id, ride_id, subject_user_id, status')
        .eq('id', req.params.id)
        .maybeSingle(),
    );
    if (!existing) {
      res.status(404).json({ error: 'No-show dispute not found.' });
      return;
    }
    const scope = organizationAdminScope(req, existing.organization_id);
    if (scope.error) {
      res.status(scope.status).json({ error: scope.error });
      return;
    }
    const notes =
      typeof req.body?.review_notes === 'string'
        ? req.body.review_notes.trim().slice(0, 1000)
        : null;
    const updated = unwrap(
      await supabase
        .from('no_show_disputes')
        .update({
          status,
          reviewer_id: req.admin.id,
          review_notes: notes,
          resolved_at: ['confirmed', 'dismissed'].includes(status)
            ? new Date().toISOString()
            : null,
        })
        .eq('id', req.params.id)
        .select('*')
        .single(),
    );
    if (status === 'confirmed') {
      const { error: reliabilityError } = await supabase.from('reliability_events').upsert(
        {
          user_id: existing.subject_user_id,
          organization_id: existing.organization_id,
          ride_id: existing.ride_id,
          event_type: 'confirmed_no_show',
          verified: true,
          confidence: 0.8,
          source: 'admin_review',
        },
        { onConflict: 'user_id,ride_id,event_type' },
      );
      if (reliabilityError) throw reliabilityError;
    }
    if (req.admin.id) {
      const { error: auditError } = await supabase.from('admin_audit_logs').insert({
        actor_id: req.admin.id,
        action: 'no_show_dispute_review',
        target_type: 'no_show_dispute',
        target_id: req.params.id,
        changes: { from: existing.status, to: status, review_notes: notes },
      });
      if (auditError) throw auditError;
    }
    res.json(updated);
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
        { count: 'exact' },
      )
      .in('role', ['admin', 'moderator']);
    if (orgId) query = query.eq('profile.organization_id', orgId);
    await sendPage(res, query, mapAdmin, req);
  }),
);

app.get(
  '/api/analytics',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let orgsQuery = supabase.from('organizations').select('id, name');
    let ridesQuery = supabase
      .from('rides')
      .select('id, organization_id, status, created_at, departure_time');
    let profilesQuery = supabase.from('profiles').select('id, organization_id, created_at');
    let requestsQuery = supabase.from('ride_requests').select('ride_id, created_at');
    if (orgId) {
      orgsQuery = orgsQuery.eq('id', orgId);
      ridesQuery = ridesQuery.eq('organization_id', orgId);
      profilesQuery = profilesQuery.eq('organization_id', orgId);
      requestsQuery = requestsQuery
        .select('ride_id, created_at, ride:rides!inner(organization_id)')
        .eq('ride.organization_id', orgId);
    }
    const [orgs, rides, profiles, requests] = await Promise.all([
      orgsQuery,
      ridesQuery,
      profilesQuery,
      requestsQuery,
    ]);
    const orgRows = (unwrap(orgs) ?? []).filter((org) => !orgId || org.id === orgId);
    const rideRows = (unwrap(rides) ?? []).filter(
      (ride) => !orgId || ride.organization_id === orgId,
    );
    const rideIds = new Set(rideRows.map((ride) => ride.id));
    const profileRows = (unwrap(profiles) ?? []).filter(
      (profile) => !orgId || profile.organization_id === orgId,
    );
    const requestRows = (unwrap(requests) ?? []).filter((request) =>
      orgId ? rideIds.has(request.ride_id) : true,
    );
    res.json(
      analytics({ orgs: orgRows, rides: rideRows, profiles: profileRows, requests: requestRows }),
    );
  }),
);

app.get(
  '/api/green-impact',
  route(async (req, res) => {
    const organizationId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('rides')
      .select(
        'id, organization_id, status, start_lat, start_lng, end_lat, end_lng, estimated_distance_km, estimated_detour_km, vehicle_category',
      )
      .eq('status', 'completed')
      .order('departure_time', { ascending: false })
      .limit(1000);
    if (organizationId) query = query.eq('organization_id', organizationId);
    const rides = unwrap(await query) ?? [];
    const records = await ensureImpactRecords(supabase, rides);
    const byOrganization = new Map();
    for (const record of records) {
      const rows = byOrganization.get(record.organization_id) ?? [];
      rows.push(record);
      byOrganization.set(record.organization_id, rows);
    }
    let organizationsQuery = supabase.from('organizations').select('id, name');
    if (organizationId) organizationsQuery = organizationsQuery.eq('id', organizationId);
    const organizations = unwrap(await organizationsQuery) ?? [];
    res.json({
      scope: { type: organizationId ? 'organization' : 'platform', organizationId },
      methodologyVersion: 'greencommute-baseline-2026-01',
      labels: {
        fuel: 'Estimated fuel saved',
        co2e: 'Estimated CO2e avoided'
      },
      summary: aggregateGreenImpact(records),
      organizations: organizations
        .filter((organization) => !organizationId || organization.id === organizationId)
        .map((organization) => ({
          id: organization.id,
          name: organization.name,
          ...aggregateGreenImpact(byOrganization.get(organization.id) ?? []),
        })),
    });
  }),
);

app.get(
  '/api/leaderboard',
  route(async (req, res) => {
    const organizationId = scopedOrg(req.admin, queryOrg(req));
    const requestedSort = Array.isArray(req.query.sort) ? req.query.sort[0] : req.query.sort;
    const sort = LEADERBOARD_SORTS.includes(requestedSort)
      ? requestedSort
      : organizationId
        ? 'rides'
        : 'fuel';
    let rideQuery = supabase
      .from('rides')
      .select(
        'id, driver_id, organization_id, status, start_lat, start_lng, end_lat, end_lng, estimated_distance_km, estimated_detour_km, vehicle_category',
      )
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (organizationId) rideQuery = rideQuery.eq('organization_id', organizationId);
    const rides = unwrap(await rideQuery) ?? [];
    const records = await ensureImpactRecords(supabase, rides);
    const driverIds = [...new Set(rides.map((ride) => ride.driver_id).filter(Boolean))];
    const profiles = driverIds.length
      ? (unwrap(
          await supabase
            .from('profiles')
            .select('id, full_name, rating_avg, rating_count, organization_id')
            .in('id', driverIds),
        ) ?? [])
      : [];
    let organizationsQuery = supabase.from('organizations').select('id, name');
    if (organizationId) organizationsQuery = organizationsQuery.eq('id', organizationId);
    const organizations = unwrap(await organizationsQuery) ?? [];
    const board = buildLeaderboard({
      rides,
      impacts: records,
      profiles,
      organizations,
      sort,
      organizationId,
    });
    res.json({
      scope: { type: organizationId ? 'organization' : 'platform', organizationId },
      labels: {
        fuel: 'Estimated fuel saved',
        co2e: 'Estimated CO2e avoided',
        cost: 'Estimated cost saved',
        rides: 'Rides offered',
        rating: 'Driver rating',
      },
      assumptions: `Cost is estimated fuel saved × ₹${PETROL_INR_PER_LITRE}/L. Savings count only completed rides that carried another person. The board uses the latest 1,000 rides in this view.`,
      ...board,
    });
  }),
);

async function platformSettings(req, res) {
  if (!adminOnly(req, res)) return;
  const rows = unwrap(await supabase.from('pilot_config').select('key, value')) ?? [];
  res.json(mapSettings(rows));
}

app.get('/api/platform/settings', route(platformSettings));
app.get('/api/platform/:scope/settings', route(platformSettings));

function mapAnnouncement(row) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    organization_id: row.organization_id ?? null,
    org: row.organization?.name || (row.organization_id ? '—' : 'All organizations'),
    created: row.created_at || '',
  };
}

const ANNOUNCEMENT_SELECT =
  'id, title, body, organization_id, created_at, organization:organizations(name)';

app.get(
  '/api/announcements',
  route(async (req, res) => {
    const orgId = scopedOrg(req.admin, queryOrg(req));
    let query = supabase
      .from('announcements')
      .select(ANNOUNCEMENT_SELECT, { count: 'exact' })
      .order('created_at', { ascending: false });
    if (orgId) query = query.or(`organization_id.eq.${orgId},organization_id.is.null`);
    await sendPage(res, query, mapAnnouncement, req);
  }),
);

app.post(
  '/api/announcements',
  route(async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!title || title.length > 120 || !body || body.length > 2000) {
      res
        .status(400)
        .json({ error: 'Enter a title up to 120 characters and a message up to 2000.' });
      return;
    }
    if (!req.admin.id) {
      res.status(400).json({ error: 'A signed-in admin is required to post an announcement.' });
      return;
    }
    let organizationId = null;
    if (req.admin.role !== 'admin') {
      if (!req.admin.organizationId) {
        res.status(403).json({ error: 'Your account is not assigned to an organization.' });
        return;
      }
      organizationId = req.admin.organizationId;
    } else if (req.body?.organization_id) {
      if (!isUuid(req.body.organization_id)) {
        res.status(400).json({ error: 'Organization id is invalid.' });
        return;
      }
      organizationId = req.body.organization_id;
    }
    const created = unwrap(
      await supabase
        .from('announcements')
        .insert({ title, body, organization_id: organizationId, created_by: req.admin.id })
        .select(ANNOUNCEMENT_SELECT)
        .single(),
    );
    const { error: auditError } = await supabase.from('admin_audit_logs').insert({
      actor_id: req.admin.id,
      action: 'announcement_create',
      target_type: 'announcement',
      target_id: created.id,
      changes: { title, organization_id: organizationId },
    });
    if (auditError) throw auditError;
    res.status(201).json(mapAnnouncement(created));
  }),
);

app.get(
  '/api/export/:resource',
  route(async (req, res) => {
    const resource = req.params.resource;
    const orgId = scopedOrg(req.admin, queryOrg(req));
    const collected = [];
    const pageSize = 100;
    for (let offset = 0; offset < 1000; offset += pageSize) {
      let query;
      if (resource === 'profiles') {
        query = supabase
          .from('profiles')
          .select('full_name, email, role_hint, account_status, organization:organizations(name)', {
            count: 'exact',
          })
          .order('created_at', { ascending: false });
        if (orgId) query = query.eq('organization_id', orgId);
      } else if (resource === 'rides') {
        query = supabase
          .from('rides')
          .select(RIDE_SELECT, { count: 'exact' })
          .order('departure_time', { ascending: false });
        if (orgId) query = query.eq('organization_id', orgId);
      } else if (resource === 'bookings') {
        query = supabase
          .from('ride_requests')
          .select(BOOKING_SELECT, { count: 'exact' })
          .order('created_at', { ascending: false });
        if (orgId) query = query.eq('ride.organization_id', orgId);
      } else {
        res.status(404).json({ error: 'That export is not available.' });
        return;
      }
      const { data, error, count } = await query.range(offset, offset + pageSize - 1);
      if (error) throw error;
      const mapped = (data ?? []).map((row) => {
        if (resource === 'profiles') {
          return {
            name: row.full_name || '',
            email: row.email || '',
            organization: row.organization?.name || '',
            role: row.role_hint || '',
            status: row.account_status || '',
          };
        }
        if (resource === 'rides') {
          const ride = mapRide(row);
          return {
            from: ride.start,
            to: ride.dest,
            organization: ride.org,
            driver: ride.driver,
            when: `${ride.date} ${ride.time}`,
            booked: ride.booked,
            seats: ride.seats,
            status: ride.status,
          };
        }
        const booking = mapBooking(row);
        return {
          passenger: booking.passenger,
          ride: booking.ride,
          driver: booking.driver,
          organization: booking.org,
          status: booking.status,
        };
      });
      collected.push(...mapped);
      if (collected.length >= (count ?? 0) || (data ?? []).length < pageSize) break;
    }
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="${resource}.csv"`);
    res.send(toCsv(collected));
  }),
);

app.get(
  '/api/platform/audit-logs',
  route(async (req, res) => {
    if (!adminOnly(req, res)) return;
    const query = supabase
      .from('admin_audit_logs')
      .select('id, action, created_at, actor_id, actor:profiles!actor_id(full_name)', {
        count: 'exact',
      })
      .order('created_at', { ascending: false });
    await sendPage(res, query, (row) => ({ ...row, status: 'Success' }), req);
  }),
);

async function loadMetricRows(start) {
  const { data, error } = await supabase
    .from('api_metric_buckets')
    .select(
      'bucket_minute, organization_id, category, status_class, requests, duration_sum_ms, hist',
    )
    .gte('bucket_minute', start.toISOString())
    .limit(5000);
  if (error) return { rows: collector.snapshot(), persisted: false };
  return { rows: mergeRows(data, collector.snapshot()), persisted: true };
}

async function flushMetrics() {
  const drained = collector.drain();
  if (!drained.length) return;
  const { error } = await supabase.rpc('add_api_metrics', { p_rows: drained });
  if (error) collector.restore(drained);
}

app.get(
  '/api/system/health',
  route(async (req, res) => {
    const minutes = windowMinutes(req.query.minutes);
    const end = new Date();
    const start = new Date(end.getTime() - minutes * 60000);
    const orgId = scopedOrg(req.admin, queryOrg(req));
    const database = await databaseState();
    const loaded = await loadMetricRows(start);
    const summary = summarize(loaded.rows, { start, end, organizationId: orgId });
    let organizations = [];
    let organizationName = null;
    if (req.admin.role === 'admin' && !orgId) {
      const orgs = unwrap(await supabase.from('organizations').select('id, name, status')) ?? [];
      organizations = organizationRows(loaded.rows, orgs, start, end);
    } else if (orgId) {
      const org = unwrap(
        await supabase
          .from('organizations')
          .select('id, name, status')
          .eq('id', orgId)
          .maybeSingle(),
      );
      organizationName = org?.name ?? null;
      if (org) organizations = organizationRows(loaded.rows, [org], start, end);
    }
    const unattributed = orgId
      ? null
      : summarize(loaded.rows, { start, end, organizationId: UNATTRIBUTED });
    res.json({
      scope: { type: orgId ? 'organization' : 'platform', organizationId: orgId },
      window: { start: start.toISOString(), end: end.toISOString(), minutes },
      availability: { process: 'up', database },
      serviceRoleConfigured: keyRole(serviceKey) === 'service_role',
      telemetry: loaded.persisted ? (summary.measured ? 'available' : 'empty') : 'memory',
      ...summary,
      organizations,
      unattributedRequests: unattributed?.requests.total ?? 0,
      incidents: incidentsFor({ summary, database, organizationName }),
      lastUpdated: end.toISOString(),
      alerting: 'dashboard-only',
    });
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
  console.warn(`GreenCommute API listening on ${port}`);
});
supabaseProxy.attach(server);
const rideNotificationWorker = createRideNotificationWorker({ client: supabase });
const metricTimer = setInterval(() => {
  flushMetrics().catch(() => {});
}, 20000);
metricTimer.unref?.();

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    rideNotificationWorker.stop();
    server.close(() => process.exit(0));
  });
}
