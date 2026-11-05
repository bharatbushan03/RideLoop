const DEFAULT_HOST = 'atlas.microsoft.com';

const TILESET_BY_STYLE = {
  road: 'microsoft.base.road',
  standard: 'microsoft.base.road',
  dark: 'microsoft.base.darkgrey',
  night: 'microsoft.base.darkgrey',
  grayscale_dark: 'microsoft.base.darkgrey',
  satellite: 'microsoft.imagery',
  hybrid: 'microsoft.base.hybrid.road',
  satellite_road_labels: 'microsoft.base.hybrid.road',
};

const ALLOWED_AZURE_PATHS = new Set([
  '/search/fuzzy/json',
  '/search/address/reverse/json',
  '/route/directions/json',
]);

const ALLOWED_QUERY = new Set([
  'query',
  'typeahead',
  'limit',
  'countrySet',
  'language',
  'lat',
  'lon',
  'idxSet',
  'travelMode',
  'routeType',
  'traffic',
  'instructionsType',
  'routeRepresentation',
]);

function one(value) {
  return Array.isArray(value) ? value[0] : value;
}

export function azureMapsHost(domain) {
  const trimmed = String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];
  if (
    trimmed === 'atlas.microsoft.com' ||
    trimmed.endsWith('.atlas.microsoft.com') ||
    trimmed === 'atlas.azure.us' ||
    trimmed === 'atlas.azure.cn'
  ) {
    return trimmed;
  }
  return DEFAULT_HOST;
}

export function styleName(style) {
  const key = String(one(style) || '').trim().toLowerCase();
  return TILESET_BY_STYLE[key] ? key : 'road';
}

export function tilesetForStyle(style) {
  return TILESET_BY_STYLE[styleName(style)];
}

export function validTile(zoom, x, y) {
  if (![zoom, x, y].every((value) => Number.isInteger(value))) return false;
  if (zoom < 0 || zoom > 22 || x < 0 || y < 0) return false;
  const limit = 2 ** zoom;
  return x < limit && y < limit;
}

export function azurePathFromRequest(originalUrl) {
  const pathname = new URL(String(originalUrl || '/'), 'http://localhost').pathname;
  const prefix = '/api/maps/azure';
  if (!pathname.startsWith(prefix)) return null;
  const azurePath = pathname.slice(prefix.length) || '/';
  return ALLOWED_AZURE_PATHS.has(azurePath) ? azurePath : null;
}

export function sanitizeAzureParams(query) {
  const params = {};
  for (const key of ALLOWED_QUERY) {
    const raw = one(query?.[key]);
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 300) continue;
    if (key === 'limit') {
      const limit = Number(trimmed);
      if (!Number.isInteger(limit) || limit < 1 || limit > 10) continue;
      params.limit = String(limit);
      continue;
    }
    if (key === 'instructionsType' && !['text', 'coded', 'tagged'].includes(trimmed)) continue;
    if (
      key === 'routeRepresentation' &&
      !['polyline', 'summaryOnly', 'none'].includes(trimmed)
    ) {
      continue;
    }
    params[key] = trimmed;
  }
  return params;
}

function clientHeaders(clientId) {
  const trimmed = String(clientId || '').trim();
  const headers = { Accept: 'application/json' };
  if (/^[0-9a-f-]{36}$/i.test(trimmed)) headers['x-ms-client-id'] = trimmed;
  return headers;
}

function redact(text, secret) {
  if (!secret || !text.includes(secret)) return text;
  return text.split(secret).join('[redacted]');
}

export function registerMapGateway(app, { env = process.env, fetchImpl = fetch, createRateLimiter }) {
  const apiKey = String(env.AZURE_MAPS_SUBSCRIPTION_KEY || '').trim();
  const configured = Boolean(apiKey && !apiKey.startsWith('your-'));
  const host = azureMapsHost(env.AZURE_MAPS_DOMAIN);
  const headers = clientHeaders(env.AZURE_MAPS_CLIENT_ID);
  const tileLimit = createRateLimiter({ limit: 1200, windowMs: 60_000, name: 'maps-tile' });
  const searchLimit = createRateLimiter({ limit: 60, windowMs: 60_000, name: 'maps-search' });

  app.get('/api/maps/status', (_req, res) => {
    res.json({ configured, style: styleName(env.AZURE_MAPS_STYLE) });
  });

  app.get('/api/maps/tile', tileLimit, async (req, res) => {
    if (!configured) {
      res.status(503).json({ error: 'Maps are not configured.' });
      return;
    }
    const zoom = Number(one(req.query.zoom));
    const x = Number(one(req.query.x));
    const y = Number(one(req.query.y));
    if (!validTile(zoom, x, y)) {
      res.status(400).json({ error: 'Invalid tile.' });
      return;
    }
    const url = new URL(`https://${host}/map/tile`);
    url.searchParams.set('api-version', '2024-04-01');
    url.searchParams.set('tilesetId', tilesetForStyle(req.query.style));
    url.searchParams.set('tileSize', '256');
    url.searchParams.set('zoom', String(zoom));
    url.searchParams.set('x', String(x));
    url.searchParams.set('y', String(y));
    url.searchParams.set('subscription-key', apiKey);
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'error',
        headers: { Accept: 'image/*' },
        signal: AbortSignal.timeout(8000),
      });
      const type = response.headers.get('content-type') || '';
      if (!response.ok || !type.startsWith('image/')) {
        await response.body?.cancel?.();
        res.status(502).json({ error: 'Map tile failed.' });
        return;
      }
      res.setHeader('Content-Type', type.split(';')[0]);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(await response.arrayBuffer()));
    } catch {
      if (!res.headersSent) res.status(502).json({ error: 'Map tile failed.' });
    }
  });

  app.use('/api/maps/azure', searchLimit, async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    if (!configured) {
      res.status(503).json({ error: 'Maps are not configured.' });
      return;
    }
    const azurePath = azurePathFromRequest(req.originalUrl);
    if (!azurePath) {
      res.status(404).json({ error: 'Not found.' });
      return;
    }
    const url = new URL(`https://${host}${azurePath}`);
    url.searchParams.set('api-version', '1.0');
    for (const [key, value] of Object.entries(sanitizeAzureParams(req.query))) {
      url.searchParams.set(key, value);
    }
    url.searchParams.set('subscription-key', apiKey);
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'error',
        headers,
        signal: AbortSignal.timeout(8000),
      });
      const body = redact(await response.text(), apiKey);
      if (!response.ok) {
        res.status(502).json({ error: 'Map request failed.' });
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.send(body);
    } catch {
      if (!res.headersSent) res.status(502).json({ error: 'Map request failed.' });
    }
  });
}
