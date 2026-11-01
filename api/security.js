import { createHash, timingSafeEqual } from 'node:crypto';

const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'cookie',
]);

const UNSAFE_CLIENT_MESSAGE =
  /password|token|secret|api[_-]?key|syntax error|does not exist|stack|jwt|service_role|permission denied|duplicate key|violates|relation |column |sqlstate|pgrst|supabase/i;

export function logSecurityEvent(event, details = {}) {
  const safe = {};
  for (const [key, value] of Object.entries(details)) {
    if (/password|token|secret|authorization|apikey|api_key/i.test(key)) continue;
    safe[key] = value;
  }
  console.info(JSON.stringify({ event, at: new Date().toISOString(), ...safe }));
}

export function emailFingerprint(email) {
  return createHash('sha256').update(String(email)).digest('hex').slice(0, 12);
}

export function adminOpenAccessEnabled(env = process.env) {
  return env.ADMIN_OPEN_ACCESS === 'true' && env.NODE_ENV === 'development';
}

export function clientIp(req) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(ip).slice(0, 80);
}

export function createRateLimiter({ limit, windowMs, name }) {
  const hits = new Map();
  return function rateLimit(req, res, next) {
    const now = Date.now();
    const key = `${name}:${clientIp(req)}`;
    const recent = (hits.get(key) || []).filter((at) => now - at < windowMs);
    if (recent.length >= limit) {
      const retryAfter = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      logSecurityEvent('auth.rate_limited', { route: name, ip: clientIp(req) });
      res.status(429).json({ error: 'Too many requests. Try again later.' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      for (const [entry, times] of hits) {
        if (times.every((at) => now - at >= windowMs)) hits.delete(entry);
      }
    }
    next();
  };
}

export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader(
    'Permissions-Policy',
    'accelerometer=(), camera=(), geolocation=(), microphone=(), payment=(), usb=()',
  );
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  }
  next();
}

export function corsOriginDelegate(configuredOrigins, { production }) {
  const allowed = new Set(configuredOrigins.filter(Boolean));
  if (!production) {
    for (const origin of DEV_ORIGINS) allowed.add(origin);
  }
  return function resolveOrigin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }
    callback(null, allowed.has(origin));
  };
}

export function safeClientMessage(message) {
  if (typeof message !== 'string') return 'Request failed.';
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 200 || UNSAFE_CLIENT_MESSAGE.test(trimmed)) {
    return 'Request failed.';
  }
  return trimmed;
}

export function sessionTokens(session) {
  if (!session?.access_token || !session?.refresh_token) return null;
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  };
}

export function escapeIlike(value) {
  return String(value).replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function secretsMatch(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || !left || !right) return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function driverDocumentPath(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('\\') || trimmed.includes('..')) return null;

  let path = trimmed;
  try {
    const url = new URL(trimmed);
    const marker = '/driver-documents/';
    const index = url.pathname.indexOf(marker);
    if (index === -1) return null;
    path = decodeURIComponent(url.pathname.slice(index + marker.length));
  } catch {
    path = trimmed.replace(/^\/+/, '');
  }

  path = path.replace(/^\/+/, '');
  if (!path || path.includes('..') || path.includes('\\') || path.includes('\0')) return null;
  if (!/^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/i.test(path)) return null;
  return path;
}

export function forwardedProxyHeaders(headers, serviceKey) {
  const next = {};
  for (const [key, value] of Object.entries(headers || {})) {
    if (HOP_BY_HOP.has(key.toLowerCase())) continue;
    next[key] = value;
  }
  const authorization = Array.isArray(next.authorization)
    ? next.authorization.join(' ')
    : String(next.authorization || '');
  const apiKey = String(next.apikey || next['api-key'] || '');
  const bearer = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : authorization.trim();
  if (serviceKey && (secretsMatch(bearer, serviceKey) || secretsMatch(apiKey, serviceKey))) {
    return { blocked: true, headers: null };
  }
  return { blocked: false, headers: next };
}
