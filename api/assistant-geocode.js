import {
  OSM_USER_AGENT,
  mapsProvider,
  osrmToAzure,
  osrmUrl,
  photonFeaturesToAzure,
  photonSearchUrl,
} from './osm-maps.js';

const INDIA_BIAS = { latitude: 32.7266, longitude: 74.857 };
const DEFAULT_HOST = 'atlas.microsoft.com';

function azureHost(domain) {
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

function clientHeaders(clientId) {
  const trimmed = String(clientId || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(trimmed)) return { Accept: 'application/json' };
  return { Accept: 'application/json', 'x-ms-client-id': trimmed };
}

function coordinatePair(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (![lat, lon].every((value) => Number.isFinite(value))) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (lat === 0 && lon === 0) return null;
  return { latitude: lat, longitude: lon };
}

export function createGeocoder({ env = process.env, fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  if (mapsProvider(env) === 'osm') return createOsmGeocoder({ fetchImpl, timeoutMs });

  const apiKey = env.AZURE_MAPS_SUBSCRIPTION_KEY?.trim() || '';
  const host = azureHost(env.AZURE_MAPS_DOMAIN);
  const headers = clientHeaders(env.AZURE_MAPS_CLIENT_ID);
  const configured = Boolean(apiKey && !apiKey.startsWith('your-'));

  async function get(path, params) {
    const url = new URL(`https://${host}${path}`);
    url.searchParams.set('api-version', '1.0');
    for (const [key, value] of Object.entries(params)) {
      if (value != null && value !== '') url.searchParams.set(key, String(value));
    }
    url.searchParams.set('subscription-key', apiKey);
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'error',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel?.();
      const error = new Error('Location provider request failed.');
      error.code = 'GEOCODE_UNAVAILABLE';
      throw error;
    }
    return response.json();
  }

  return {
    isConfigured: () => configured,
    async geocode(query) {
      const text = typeof query === 'string' ? query.trim() : '';
      if (text.length < 2 || text.length > 120) return null;
      if (!configured) {
        const error = new Error('Location lookup is not configured.');
        error.code = 'GEOCODE_NOT_CONFIGURED';
        throw error;
      }
      const payload = await get('/search/fuzzy/json', {
        query: text,
        limit: 1,
        countrySet: 'IN',
        lat: INDIA_BIAS.latitude,
        lon: INDIA_BIAS.longitude,
        language: 'en-US',
      });
      const item = payload?.results?.[0];
      const position = coordinatePair(item?.position?.lat, item?.position?.lon);
      if (!position) return null;
      const label = item?.address?.freeformAddress || item?.poi?.name || text;
      return { ...position, label: String(label).slice(0, 200) };
    },
    async routeMeters(points) {
      if (!configured || !Array.isArray(points) || points.length < 2) return null;
      const query = points
        .map((point) => coordinatePair(point?.latitude, point?.longitude))
        .filter(Boolean)
        .map((point) => `${point.latitude},${point.longitude}`)
        .join(':');
      if (query.split(':').length < 2) return null;
      const payload = await get('/route/directions/json', {
        query,
        travelMode: 'car',
      });
      const distance = payload?.routes?.[0]?.summary?.lengthInMeters;
      return typeof distance === 'number' && distance > 0 ? distance : null;
    },
  };
}

function createOsmGeocoder({ fetchImpl, timeoutMs }) {
  async function getJson(url) {
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { Accept: 'application/json', 'User-Agent': OSM_USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel?.();
      const error = new Error('Location provider request failed.');
      error.code = 'GEOCODE_UNAVAILABLE';
      throw error;
    }
    return response.json();
  }

  return {
    isConfigured: () => true,
    async geocode(query) {
      const text = typeof query === 'string' ? query.trim() : '';
      if (text.length < 2 || text.length > 120) return null;
      const payload = await getJson(
        photonSearchUrl({
          query: text,
          limit: '1',
          lat: INDIA_BIAS.latitude,
          lon: INDIA_BIAS.longitude,
        }),
      );
      const item = photonFeaturesToAzure(payload).results[0];
      const position = coordinatePair(item?.position?.lat, item?.position?.lon);
      if (!position) return null;
      const label = item?.address?.freeformAddress || item?.poi?.name || text;
      return { ...position, label: String(label).slice(0, 200) };
    },
    async routeMeters(points) {
      if (!Array.isArray(points) || points.length < 2) return null;
      const routePoints = points.map((point) => coordinatePair(point?.latitude, point?.longitude)).filter(Boolean);
      if (routePoints.length < 2) return null;
      const payload = await getJson(osrmUrl(routePoints));
      const distance = osrmToAzure(payload)?.routes?.[0]?.summary?.lengthInMeters;
      return typeof distance === 'number' && distance > 0 ? distance : null;
    },
  };
}

export function detourRatio(directMeters, viaMeters) {
  if (!(directMeters > 0) || !(viaMeters > 0)) return null;
  return Math.max(0, (viaMeters - directMeters) / directMeters);
}
