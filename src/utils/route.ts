import type { RouteEstimate, SelectedLocation } from '@/types/location';

const EARTH_RADIUS_METERS = 6_371_000;

export function haversineDistanceMeters(
  start: Pick<SelectedLocation, 'latitude' | 'longitude'>,
  end: Pick<SelectedLocation, 'latitude' | 'longitude'>,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(end.latitude - start.latitude);
  const dLng = toRad(end.longitude - start.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(start.latitude)) * Math.cos(toRad(end.latitude)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function distanceParts(meters: number): { value: string; unit: 'm' | 'km' } {
  if (meters < 1000) {
    return { value: String(Math.round(meters)), unit: 'm' };
  }
  const km = meters / 1000;
  if (km < 10) {
    return { value: km.toFixed(1), unit: 'km' };
  }
  return { value: String(Math.round(km)), unit: 'km' };
}

export function formatDistance(meters: number): string {
  const { value, unit } = distanceParts(meters);
  return `${value} ${unit}`;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} min`;
  }
  const hours = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  if (hours === 0) {
    return `${mins} min`;
  }
  return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
}

export function haversineRouteEstimate(
  start: SelectedLocation,
  end: SelectedLocation,
): RouteEstimate {
  const distanceMeters = haversineDistanceMeters(start, end);
  return {
    distanceMeters,
    distanceLabel: `~${formatDistance(distanceMeters)}`,
    durationSeconds: null,
    durationLabel: null,
    method: 'haversine',
  };
}
