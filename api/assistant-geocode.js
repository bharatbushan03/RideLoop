const INDIA_BIAS = [74.857, 32.7266];

function coordinatePair(position) {
  if (!Array.isArray(position) || position.length < 2) return null;
  const longitude = Number(position[0]);
  const latitude = Number(position[1]);
  if (![latitude, longitude].every((value) => Number.isFinite(value))) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

function placePosition(item) {
  return coordinatePair(item?.Position || item?.Place?.Position);
}

export function createGeocoder({ env = process.env, fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const apiKey = env.AWS_LOCATION_API_KEY?.trim() || '';
  const region = env.AWS_LOCATION_REGION?.trim() || '';
  const configured = Boolean(apiKey && region && !apiKey.startsWith('your-'));

  async function post(service, path, body) {
    const url = `https://${service}.geo.${region}.amazonaws.com${path}?key=${encodeURIComponent(apiKey)}`;
    const response = await fetchImpl(url, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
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
      const payload = await post('places', '/v2/geocode', {
        QueryText: text,
        MaxResults: 1,
        BiasPosition: INDIA_BIAS,
        Filter: { IncludeCountries: ['IND'] },
      });
      const item = payload?.ResultItems?.[0];
      const position = placePosition(item);
      if (!position) return null;
      const label = item?.Title || item?.Address?.Label || item?.Place?.Address?.Label || text;
      return { ...position, label: String(label).slice(0, 200) };
    },
    async routeMeters(points) {
      if (!configured || !Array.isArray(points) || points.length < 2) return null;
      const origin = points[0];
      const destination = points[points.length - 1];
      const waypoints = points.slice(1, -1).map((point) => ({ Position: [point.longitude, point.latitude] }));
      const payload = await post('routes', '/v2/routes', {
        Origin: [origin.longitude, origin.latitude],
        Destination: [destination.longitude, destination.latitude],
        ...(waypoints.length ? { Waypoints: waypoints } : {}),
        TravelMode: 'Car',
      });
      const distance = payload?.Routes?.[0]?.Summary?.Distance;
      return typeof distance === 'number' && distance > 0 ? distance : null;
    },
  };
}

export function detourRatio(directMeters, viaMeters) {
  if (!(directMeters > 0) || !(viaMeters > 0)) return null;
  return Math.max(0, (viaMeters - directMeters) / directMeters);
}
