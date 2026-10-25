const EARTH_RADIUS_METERS = 6_371_000;

export function haversineDistanceMeters(a, b) {
  const toRadians = (value) => (value * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const latitudeA = toRadians(a.latitude);
  const latitudeB = toRadians(b.latitude);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const value = Math.min(1, sinLat ** 2 + Math.cos(latitudeA) * Math.cos(latitudeB) * sinLng ** 2);
  return EARTH_RADIUS_METERS * 2 * Math.asin(Math.sqrt(value));
}

export function isQualifyingLocationSample({
  accuracyM,
  recordedAt,
  now = Date.now(),
  maxAccuracyM,
  staleSeconds,
}) {
  if (!Number.isFinite(accuracyM) || accuracyM < 0 || accuracyM > maxAccuracyM) return false;
  const timestamp = new Date(recordedAt).getTime();
  return (
    Number.isFinite(timestamp) && now - timestamp >= 0 && now - timestamp <= staleSeconds * 1000
  );
}

export function evaluatePickupProximity({
  status,
  distanceM,
  consecutiveSamples,
  approachMeters = 150,
  arrivalMeters = 50,
  requiredSamples = 2,
}) {
  if (distanceM <= arrivalMeters) {
    const nextSamples = consecutiveSamples + 1;
    return {
      status: nextSamples >= requiredSamples && status !== 'picked_up' ? 'arrived' : 'approaching',
      consecutiveSamples: nextSamples,
      approaching: status === 'scheduled',
      arrived: nextSamples >= requiredSamples && status !== 'picked_up',
    };
  }
  if (distanceM <= approachMeters) {
    return {
      status: status === 'scheduled' ? 'approaching' : status,
      consecutiveSamples: 0,
      approaching: status === 'scheduled',
      arrived: false,
    };
  }
  return {
    status: status === 'approaching' ? 'scheduled' : status,
    consecutiveSamples: 0,
    approaching: false,
    arrived: false,
  };
}
