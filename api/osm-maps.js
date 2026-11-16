/** Temporary free maps. OpenStreetMap tiles via CARTO, place search via Photon, driving routes via the public OSRM demo. Set MAPS_PROVIDER=azure to use Azure Maps again. */

export const OSM_USER_AGENT = 'RideLoop/1.0 (campus carpool; temporary OpenStreetMap fallback)';

const INDIA_BBOX = '68.1,6.5,97.4,37.2';

const CARTO_STYLE = {
  road: 'voyager',
  standard: 'voyager',
  dark: 'dark_all',
  night: 'dark_all',
  grayscale_dark: 'dark_all',
  satellite: 'voyager',
  hybrid: 'voyager',
  satellite_road_labels: 'voyager',
};

export function mapsProvider(env = process.env) {
  const value = String(env.MAPS_PROVIDER || 'osm')
    .trim()
    .toLowerCase();
  return value === 'azure' ? 'azure' : 'osm';
}

export function cartoTileUrl(style, zoom, x, y) {
  const name = CARTO_STYLE[String(style || '').trim().toLowerCase()] || 'voyager';
  return `https://basemaps.cartocdn.com/rastertiles/${name}/${zoom}/${x}/${y}.png`;
}

export function photonSearchUrl(params) {
  const url = new URL('https://photon.komoot.io/api/');
  url.searchParams.set('q', String(params.query || '').trim());
  url.searchParams.set('limit', String(params.limit || '5'));
  url.searchParams.set('lang', 'en');
  url.searchParams.set('bbox', INDIA_BBOX);
  if (params.lat && params.lon) {
    url.searchParams.set('lat', String(params.lat));
    url.searchParams.set('lon', String(params.lon));
  }
  return url;
}

export function photonReverseUrl(latitude, longitude) {
  const url = new URL('https://photon.komoot.io/reverse');
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('lang', 'en');
  return url;
}

function placeName(props) {
  return String(props?.name || '').trim();
}

function placeAddress(props) {
  const street = [props?.housenumber, props?.street].filter(Boolean).join(' ').trim();
  const locality = props?.city || props?.town || props?.village || props?.county || props?.district || '';
  return [street, locality, props?.state, props?.country].filter(Boolean).join(', ');
}

function featurePoint(feature) {
  const pair = feature?.geometry?.coordinates;
  if (!Array.isArray(pair)) return null;
  const longitude = Number(pair[0]);
  const latitude = Number(pair[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

function azureResult(feature) {
  const point = featurePoint(feature);
  if (!point) return null;
  const props = feature.properties || {};
  const name = placeName(props);
  const address = placeAddress(props);
  return {
    id: String(props.osm_id || `${point.latitude},${point.longitude}`),
    ...(name ? { poi: { name } } : {}),
    address: { freeformAddress: address || name || 'Selected location' },
    position: { lat: point.latitude, lon: point.longitude },
  };
}

export function photonFeaturesToAzure(payload) {
  const features = Array.isArray(payload?.features) ? payload.features : [];
  return { results: features.map(azureResult).filter(Boolean) };
}

function resultLabel(result) {
  const name = result?.poi?.name || '';
  const address = result?.address?.freeformAddress || '';
  const samePlace = address.toLowerCase() === name.toLowerCase();
  const alreadyLabeled = Boolean(name) && address.toLowerCase().startsWith(`${name.toLowerCase()},`);
  if (name && address && !samePlace && !alreadyLabeled) {
    return `${name}, ${address}`;
  }
  return address || name || 'Selected location';
}

export function photonReverseToAzure(payload, latitude, longitude) {
  const result = azureResult(payload?.features?.[0]);
  const label = result ? resultLabel(result) : 'Selected location';
  return {
    addresses: [
      {
        address: { freeformAddress: label },
        position: {
          lat: result?.position.lat ?? latitude,
          lon: result?.position.lon ?? longitude,
        },
      },
    ],
  };
}

export function parseRoutePoints(query) {
  const parts = String(query || '')
    .split(':')
    .map((part) => part.trim())
    .filter(Boolean);
  const points = [];
  for (const part of parts) {
    const [latText, lonText] = part.split(',');
    const latitude = Number(latText);
    const longitude = Number(lonText);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
    points.push({ latitude, longitude });
  }
  return points.length >= 2 ? points : null;
}

export function osrmUrl(points) {
  const path = points.map((point) => `${point.longitude},${point.latitude}`).join(';');
  const url = new URL(`https://router.project-osrm.org/route/v1/driving/${path}`);
  url.searchParams.set('overview', 'full');
  url.searchParams.set('geometries', 'geojson');
  url.searchParams.set('steps', 'true');
  return url;
}

function maneuverCode(step) {
  const type = String(step?.maneuver?.type || '').toLowerCase();
  const modifier = String(step?.maneuver?.modifier || '').toLowerCase();
  if (type === 'arrive') return 'ARRIVE';
  if (type === 'depart') return 'DEPART';
  if (modifier.includes('uturn')) return 'U_TURN';
  if (modifier === 'sharp right') return 'SHARP_RIGHT';
  if (modifier === 'sharp left') return 'SHARP_LEFT';
  if (modifier === 'slight right') return 'BEAR_RIGHT';
  if (modifier === 'slight left') return 'BEAR_LEFT';
  if (modifier === 'right') return 'TURN_RIGHT';
  if (modifier === 'left') return 'TURN_LEFT';
  return 'STRAIGHT';
}

function maneuverMessage(step) {
  const code = maneuverCode(step);
  const road = String(step?.name || '').trim();
  const onto = road ? ` onto ${road}` : '';
  switch (code) {
    case 'ARRIVE':
      return 'Arrive at the destination';
    case 'DEPART':
      return road ? `Head onto ${road}` : 'Depart';
    case 'U_TURN':
      return `Make a U-turn${onto}`;
    case 'SHARP_RIGHT':
      return `Turn sharp right${onto}`;
    case 'SHARP_LEFT':
      return `Turn sharp left${onto}`;
    case 'BEAR_RIGHT':
      return `Bear right${onto}`;
    case 'BEAR_LEFT':
      return `Bear left${onto}`;
    case 'TURN_RIGHT':
      return `Turn right${onto}`;
    case 'TURN_LEFT':
      return `Turn left${onto}`;
    default:
      return road ? `Continue onto ${road}` : 'Continue straight';
  }
}

function nearestIndex(points, target) {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    const distance = (point.latitude - target.latitude) ** 2 + (point.longitude - target.longitude) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

export function osrmToAzure(payload) {
  const route = payload?.routes?.[0];
  if (!route || payload.code !== 'Ok') return null;
  const points = (route.geometry?.coordinates || [])
    .map((pair) => {
      if (!Array.isArray(pair)) return null;
      const latitude = Number(pair[1]);
      const longitude = Number(pair[0]);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
      return { latitude, longitude };
    })
    .filter(Boolean);

  const instructions = [];
  let offset = 0;
  const steps = (route.legs || []).flatMap((leg) => leg.steps || []);
  for (const step of steps) {
    const location = step?.maneuver?.location;
    const latitude = Number(location?.[1]);
    const longitude = Number(location?.[0]);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      offset += Number(step?.distance) || 0;
      continue;
    }
    const point = { latitude, longitude };
    const pointIndex = nearestIndex(points, point);
    const maneuver = maneuverCode(step);
    instructions.push({
      routeOffsetInMeters: Math.round(offset),
      point,
      pointIndex,
      instruction: { maneuver, message: maneuverMessage(step), point, pointIndex },
    });
    offset += Number(step?.distance) || 0;
  }

  const lengthInMeters = Number(route.distance);
  const travelTimeInSeconds = Number(route.duration);
  if (!Number.isFinite(lengthInMeters) || lengthInMeters <= 0) return null;

  return {
    routes: [
      {
        summary: {
          lengthInMeters: Math.round(lengthInMeters),
          travelTimeInSeconds: Number.isFinite(travelTimeInSeconds)
            ? Math.round(travelTimeInSeconds)
            : 0,
        },
        legs: [{ points }],
        guidance: { instructions },
      },
    ],
  };
}
