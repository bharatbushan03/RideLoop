import { hardEligibility, scoreMatch } from './matching.js';

export const DEFAULT_AGENT_WEIGHTS = Object.freeze({
  pickupProximity: 0.3,
  destinationRoute: 0.3,
  departureFit: 0.2,
  seatAvailability: 0.1,
  preferences: 0.1,
});

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

export function normalizeAgentWeights(configured) {
  const weights = { ...DEFAULT_AGENT_WEIGHTS };
  if (configured && typeof configured === 'object') {
    for (const key of Object.keys(weights)) {
      const value = finite(configured[key]);
      if (value != null && value >= 0) weights[key] = value;
    }
  }
  const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
  if (total <= 0) return { ...DEFAULT_AGENT_WEIGHTS };
  return Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, value / total]));
}

export function agentScore(match, { detourRatio = null, weights = DEFAULT_AGENT_WEIGHTS } = {}) {
  if (!match?.breakdown) return null;
  const destinationRoute =
    detourRatio == null
      ? clamp(0.6 * match.breakdown.destinationProximity + 0.4 * match.breakdown.routeCompatibility)
      : clamp(1 - Math.max(0, detourRatio));
  const preferences = clamp(0.7 * match.breakdown.preferenceFit + 0.3 * match.breakdown.verification);
  const parts = {
    pickupProximity: clamp(match.breakdown.pickupProximity),
    destinationRoute,
    departureFit: clamp(match.breakdown.departureFit),
    seatAvailability: clamp(match.breakdown.capacity),
    preferences,
  };
  const normalized = normalizeAgentWeights(weights);
  const score = clamp(Object.entries(parts).reduce((total, [key, value]) => total + value * normalized[key], 0));
  return {
    score: Math.round(score * 10000) / 10000,
    parts,
    weights: normalized,
    routeMethod: detourRatio == null ? 'endpoint-proximity' : 'driving-route',
  };
}

function explanation(scored, ride) {
  const pickup =
    scored.parts.pickupProximity >= 0.8
      ? 'Pickup is close to your requested start.'
      : 'Pickup is inside the search radius.';
  const destination =
    scored.routeMethod === 'driving-route'
      ? 'Destination compatibility uses the driving route, not a straight line.'
      : scored.parts.destinationRoute >= 0.8
        ? 'Destination is close to your requested stop.'
        : 'Destination is inside the search radius. A driving-route detour was not available, so this uses endpoint proximity.';
  const time =
    scored.parts.departureFit >= 0.8
      ? 'Departure time fits your requested window.'
      : 'Departure time is near your requested window.';
  const price = ride.is_free ? 'The ride is free.' : 'A price per km is listed.';
  return [pickup, destination, time, price].join(' ');
}

export function rankAgentRides({
  request,
  rides,
  drivers = new Map(),
  organizationId,
  now = new Date(),
  weights = DEFAULT_AGENT_WEIGHTS,
  detours = new Map(),
  seatsNeeded = 1,
  limit = 5,
}) {
  const ranked = [];
  for (const ride of rides ?? []) {
    if (!ride || (ride.organization_id && ride.organization_id !== organizationId)) continue;
    if (request?.freeOnly === true && ride.is_free !== true) continue;
    if (!Number.isFinite(ride.seats_available) || ride.seats_available < Math.max(1, seatsNeeded)) continue;
    const driver = drivers instanceof Map ? drivers.get(ride.driver_id) ?? {} : drivers[ride.driver_id] ?? {};
    const eligible = hardEligibility({
      request,
      ride: { ...ride, organization_id: ride.organization_id || organizationId },
      driver,
      organizationId,
      now,
    });
    if (!eligible.ok) continue;
    const match = scoreMatch({
      request,
      ride: { ...ride, organization_id: ride.organization_id || organizationId },
      driver,
      organizationId,
      now,
    });
    if (!match) continue;
    const detour = detours instanceof Map ? detours.get(ride.id) : detours?.[ride.id];
    const scored = agentScore(match, {
      detourRatio: finite(detour?.ratio),
      weights,
    });
    if (!scored) continue;
    ranked.push({
      ride,
      driver,
      match,
      agent: {
        ...scored,
        pickupDistanceKm: match.startDistanceKm,
        destinationDistanceKm: match.endDistanceKm,
        explanation: explanation(scored, ride),
      },
    });
  }
  const cheapest = request?.pricedOnly === true || request?.cheapest === true;
  ranked.sort((left, right) => {
    if (cheapest) {
      const leftPrice = left.ride.is_free ? 0 : Number(left.ride.price_per_km ?? Number.MAX_SAFE_INTEGER);
      const rightPrice = right.ride.is_free ? 0 : Number(right.ride.price_per_km ?? Number.MAX_SAFE_INTEGER);
      if (leftPrice !== rightPrice) return leftPrice - rightPrice;
    }
    return (
      right.agent.score - left.agent.score ||
      new Date(left.ride.departure_time).getTime() - new Date(right.ride.departure_time).getTime()
    );
  });
  return ranked.slice(0, limit);
}
