const DEFAULT_WEIGHTS = Object.freeze({
  pickupProximity: 0.24,
  destinationProximity: 0.24,
  departureFit: 0.16,
  routeCompatibility: 0.14,
  preferenceFit: 0.08,
  reliability: 0.08,
  verification: 0.06,
});

export const MATCHING_MODEL_VERSION = 'deterministic-explainable-v1';

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

export function haversineKm(a, b) {
  const lat1 = finiteNumber(a?.latitude ?? a?.lat);
  const lng1 = finiteNumber(a?.longitude ?? a?.lng);
  const lat2 = finiteNumber(b?.latitude ?? b?.lat);
  const lng2 = finiteNumber(b?.longitude ?? b?.lng);
  if ([lat1, lng1, lat2, lng2].some((value) => value == null)) return null;

  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const root =
    sinLat * sinLat +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * sinLng * sinLng;
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(root)));
}

function weightsFromConfig(config = {}) {
  const configured = config?.matching_weights ?? config?.matchingWeights ?? {};
  const weights = { ...DEFAULT_WEIGHTS };
  for (const key of Object.keys(weights)) {
    const value = finiteNumber(configured[key]);
    if (value != null && value >= 0) weights[key] = value;
  }
  const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
  if (total <= 0) return DEFAULT_WEIGHTS;
  return Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, value / total]));
}

function directionAllowed(requestDirection, rideDirection, config = {}) {
  if (!requestDirection || !rideDirection) return true;
  const rules = config?.direction_rules ?? config?.directionRules ?? {};
  const allowed = rules[requestDirection];
  if (Array.isArray(allowed) && allowed.length > 0) return allowed.includes(rideDirection);
  return requestDirection === rideDirection;
}

function vehicleAllowed(request, ride, config = {}) {
  const category = ride.vehicle_category || ride.vehicleCategory || 'car';
  const allowed =
    config?.allowed_vehicle_categories ?? config?.allowedVehicleCategories ?? ['car'];
  if (Array.isArray(allowed) && !allowed.includes(category)) return false;
  if (Array.isArray(request?.vehicleCategories) && request.vehicleCategories.length > 0) {
    return request.vehicleCategories.includes(category);
  }
  return true;
}

function timeScore(departureTime, desiredTime, flexibilityMinutes) {
  const departure = new Date(departureTime).getTime();
  const desired = new Date(desiredTime).getTime();
  if (!Number.isFinite(departure) || !Number.isFinite(desired)) return 0;
  const difference = Math.abs(departure - desired) / 60000;
  if (difference > flexibilityMinutes) return 0;
  return 1 - difference / Math.max(1, flexibilityMinutes);
}

function proximityScore(distanceKm, radiusKm) {
  if (distanceKm == null || radiusKm <= 0 || distanceKm > radiusKm) return 0;
  return 1 - distanceKm / radiusKm;
}

function routeDirectionScore(request, ride) {
  const start = { latitude: ride.start_lat, longitude: ride.start_lng };
  const end = { latitude: ride.end_lat, longitude: ride.end_lng };
  const requestStart = { latitude: request.startLat, longitude: request.startLng };
  const requestEnd = { latitude: request.endLat, longitude: request.endLng };
  const dLat = end.latitude - start.latitude;
  const dLng = end.longitude - start.longitude;
  const rLat = requestEnd.latitude - requestStart.latitude;
  const rLng = requestEnd.longitude - requestStart.longitude;
  const driverMagnitude = Math.hypot(dLat, dLng);
  const riderMagnitude = Math.hypot(rLat, rLng);
  if (!driverMagnitude || !riderMagnitude) return 0.5;
  const cosine = (dLat * rLat + dLng * rLng) / (driverMagnitude * riderMagnitude);
  if (cosine < 0) return 0;
  return cosine >= 0.866 ? 1 : 0.5;
}

function preferenceScore(request, ride) {
  if (request?.freeOnly === true) return ride.is_free === true ? 1 : 0;
  if (request?.pricedOnly === true) return ride.is_free === false ? 1 : 0;
  return 1;
}

function reliabilityScore(driver = {}) {
  const count = finiteNumber(driver.rating_count ?? driver.ratingCount) ?? 0;
  const rating = finiteNumber(driver.rating_avg ?? driver.ratingAvg);
  if (count <= 0 || rating == null) return 0.5;
  const confidence = clamp(count / 10);
  return 0.5 + 0.5 * clamp(rating / 5) * confidence;
}

function verificationScore(driver = {}) {
  if (driver.identity_verified === true || driver.identityVerified === true) return 1;
  return 0;
}

export function hardEligibility({ request, ride, driver, organizationId, now = new Date() }) {
  if (!ride || ride.organization_id !== organizationId) return { ok: false, reason: 'tenant' };
  if (ride.status !== 'active') return { ok: false, reason: 'ride_status' };
  if (!Number.isFinite(ride.seats_available) || ride.seats_available < 1) {
    return { ok: false, reason: 'seats' };
  }
  if (!directionAllowed(request.direction, ride.direction, request.organizationConfig)) {
    return { ok: false, reason: 'direction' };
  }
  if (!vehicleAllowed(request, ride, request.organizationConfig)) {
    return { ok: false, reason: 'vehicle_category' };
  }
  const departure = new Date(ride.departure_time).getTime();
  if (!Number.isFinite(departure) || departure < now.getTime()) {
    return { ok: false, reason: 'departure' };
  }
  if (driver?.account_status && driver.account_status !== 'active') {
    return { ok: false, reason: 'driver_status' };
  }
  if (request?.verifiedOnly && driver?.identity_verified !== true) {
    return { ok: false, reason: 'verification' };
  }
  return { ok: true };
}

export function scoreMatch({ request, ride, driver = {}, organizationId, now = new Date() }) {
  const eligible = hardEligibility({ request, ride, driver, organizationId, now });
  if (!eligible.ok) return null;

  const config = request.organizationConfig ?? {};
  const startDistanceKm = haversineKm(
    { latitude: request.startLat, longitude: request.startLng },
    { latitude: ride.start_lat, longitude: ride.start_lng },
  );
  const endDistanceKm = haversineKm(
    { latitude: request.endLat, longitude: request.endLng },
    { latitude: ride.end_lat, longitude: ride.end_lng },
  );
  const pickupRadiusKm = finiteNumber(request.startRadiusKm) ?? 10;
  const destinationRadiusKm = finiteNumber(request.endRadiusKm) ?? 10;
  const flexibilityMinutes = finiteNumber(request.flexibilityMinutes) ?? 120;
  const scores = {
    pickupProximity: proximityScore(startDistanceKm, pickupRadiusKm),
    destinationProximity: proximityScore(endDistanceKm, destinationRadiusKm),
    departureFit: timeScore(ride.departure_time, request.departureFrom, flexibilityMinutes),
    routeCompatibility: routeDirectionScore(request, ride),
    preferenceFit: preferenceScore(request, ride),
    reliability: reliabilityScore(driver),
    verification: verificationScore(driver),
  };
  const weights = weightsFromConfig(config);
  const score = clamp(
    Object.entries(scores).reduce((total, [key, value]) => total + value * weights[key], 0),
  );
  const directionText = ride.direction === 'from_miet' ? 'same configured outbound direction' : 'same configured inbound direction';
  const reasons = [
    scores.pickupProximity >= 0.8
      ? 'Pickup is close to your requested start.'
      : 'Pickup is within your configured start radius.',
    scores.destinationProximity >= 0.8
      ? 'Destination is close to your requested destination.'
      : 'Destination is within your configured destination radius.',
    scores.departureFit >= 0.8
      ? 'Departure time fits your preference.'
      : 'Departure time is within your flexibility window.',
    directionText,
    ride.is_free ? 'Free ride preference is satisfied.' : 'Priced ride is available.',
    driver.identity_verified === true ? 'Identity verification is complete.' : 'Verification signal is unavailable.',
  ];
  const estimatedDetourKm =
    startDistanceKm == null || endDistanceKm == null
      ? null
      : Math.round((startDistanceKm + endDistanceKm) * 100) / 100;

  return {
    modelVersion: MATCHING_MODEL_VERSION,
    score: Math.round(score * 10000) / 10000,
    breakdown: scores,
    weights,
    startDistanceKm,
    endDistanceKm,
    estimatedDetourKm,
    detourEstimateLabel:
      estimatedDetourKm == null
        ? 'Route-provider detour unavailable.'
        : 'Endpoint deviation proxy; not a driving-route detour.',
    reasons,
  };
}

export function rankMatches({ request, rides, drivers = new Map(), organizationId, now = new Date() }) {
  const matches = [];
  for (const ride of rides ?? []) {
    const driver = drivers instanceof Map ? drivers.get(ride.driver_id) ?? {} : drivers[ride.driver_id] ?? {};
    const match = scoreMatch({ request, ride, driver, organizationId, now });
    if (match) matches.push({ ride, driver, match });
  }
  return matches.sort(
    (left, right) =>
      right.match.score - left.match.score ||
      new Date(left.ride.departure_time).getTime() - new Date(right.ride.departure_time).getTime(),
  );
}

export { DEFAULT_WEIGHTS };
