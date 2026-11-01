import https from 'node:https';

import { secretsMatch } from './security.js';

export const PUBLIC_SUPABASE_KEY = 'rideloop-public';
export const PROXY_PREFIXES = ['/rest', '/auth', '/storage', '/realtime', '/functions'];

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

function jwtRole(token) {
  if (typeof token !== 'string' || !token.includes('.')) return '';
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return typeof payload.role === 'string' ? payload.role : '';
  } catch {
    return '';
  }
}

function headerValue(value) {
  if (Array.isArray(value)) return value.join(', ');
  return value == null ? '' : String(value);
}

function bearerFrom(authorization) {
  const value = headerValue(authorization).trim();
  return value.toLowerCase().startsWith('bearer ') ? value.slice(7).trim() : '';
}

function isServiceCredential(token, serviceKey) {
  if (!token) return false;
  if (serviceKey && secretsMatch(token, serviceKey)) return true;
  return jwtRole(token) === 'service_role';
}

export function prepareSupabaseProxy({
  headers,
  originalUrl,
  anonKey,
  serviceKey,
  keepUpgrade = false,
}) {
  const rawUrl = String(originalUrl || '');
  if (rawUrl.includes('..') || rawUrl.includes('\\') || /%2e%2e/i.test(rawUrl)) {
    return { blocked: true, reason: 'path' };
  }

  const url = new URL(rawUrl, 'http://localhost');
  const allowed = PROXY_PREFIXES.some(
    (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`),
  );
  if (!allowed) return { blocked: true, reason: 'path' };

  const next = {};
  for (const [key, value] of Object.entries(headers || {})) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP.has(lower)) {
      if (keepUpgrade && (lower === 'connection' || lower === 'upgrade')) next[key] = value;
      continue;
    }
    next[key] = value;
  }

  const bearer = bearerFrom(next.authorization);
  const suppliedKey = headerValue(next.apikey || next['api-key']).trim();
  const queryKey = url.searchParams.get('apikey') || '';
  if (
    isServiceCredential(bearer, serviceKey) ||
    isServiceCredential(suppliedKey, serviceKey) ||
    isServiceCredential(queryKey, serviceKey)
  ) {
    return { blocked: true, reason: 'service_role' };
  }

  if (!bearer || bearer === PUBLIC_SUPABASE_KEY || jwtRole(bearer) === 'anon') {
    next.authorization = `Bearer ${anonKey}`;
  }
  next.apikey = anonKey;
  delete next['api-key'];

  if (url.pathname.startsWith('/realtime/') || url.searchParams.has('apikey')) {
    url.searchParams.set('apikey', anonKey);
  }

  return {
    blocked: false,
    headers: next,
    path: `${url.pathname}${url.search}`,
  };
}

function writeProxied(res, proxied) {
  const headers = {};
  for (const [key, value] of Object.entries(proxied.headers)) {
    const lower = key.toLowerCase();
    if (lower.startsWith('access-control-') || lower === 'set-cookie' || HOP_BY_HOP.has(lower)) continue;
    headers[key] = value;
  }
  for (const [key, value] of Object.entries(res.getHeaders())) {
    if (key.toLowerCase().startsWith('access-control-')) headers[key] = value;
  }
  res.writeHead(proxied.statusCode || 502, headers);
  proxied.pipe(res);
}

export function createSupabaseProxy({ supabaseUrl, anonKey, serviceKey, log = () => {} }) {
  const target = new URL(supabaseUrl);

  function middleware(req, res) {
    const prepared = prepareSupabaseProxy({
      headers: req.headers,
      originalUrl: req.originalUrl,
      anonKey,
      serviceKey,
    });
    if (prepared.blocked) {
      if (prepared.reason === 'service_role') {
        log('supabase.proxy.service_role_rejected', { path: req.path });
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }
      res.status(404).json({ error: 'Not found.' });
      return;
    }

    const upstream = https.request(
      {
        hostname: target.hostname,
        port: 443,
        method: req.method,
        path: prepared.path,
        headers: { ...prepared.headers, host: target.host },
      },
      (proxied) => writeProxied(res, proxied),
    );
    upstream.on('error', () => {
      if (!res.headersSent) res.status(502).json({ error: 'Supabase is unavailable.' });
    });
    req.pipe(upstream);
  }

  function attach(server) {
    server.on('upgrade', (request, socket, head) => {
      const requestUrl = request.url || '';
      if (!requestUrl.startsWith('/realtime/')) {
        socket.destroy();
        return;
      }
      const prepared = prepareSupabaseProxy({
        headers: request.headers,
        originalUrl: requestUrl,
        anonKey,
        serviceKey,
        keepUpgrade: true,
      });
      if (prepared.blocked) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      const upstream = https.request({
        hostname: target.hostname,
        port: 443,
        method: 'GET',
        path: prepared.path,
        headers: { ...prepared.headers, host: target.host },
      });
      upstream.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
        const lines = [`HTTP/1.1 ${proxyRes.statusCode || 101} ${proxyRes.statusMessage || 'Switching Protocols'}`];
        for (const [key, value] of Object.entries(proxyRes.headers)) {
          const values = Array.isArray(value) ? value : [value];
          for (const item of values) {
            if (item != null) lines.push(`${key}: ${item}`);
          }
        }
        socket.write(`${lines.join('\r\n')}\r\n\r\n`);
        if (proxyHead?.length) socket.write(proxyHead);
        if (head?.length) proxySocket.write(head);
        proxySocket.pipe(socket);
        socket.pipe(proxySocket);
        const closeBoth = () => {
          socket.destroy();
          proxySocket.destroy();
        };
        proxySocket.on('error', closeBoth);
        socket.on('error', closeBoth);
      });
      upstream.on('error', () => socket.destroy());
      upstream.on('response', (response) => {
        socket.write(
          `HTTP/1.1 ${response.statusCode || 502} ${response.statusMessage || ''}\r\nConnection: close\r\n\r\n`,
        );
        response.pipe(socket);
      });
      upstream.end();
    });
  }

  return { middleware, attach };
}
