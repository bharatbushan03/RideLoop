export type LatLng = {
  latitude: number;
  longitude: number;
};

export function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

const EARTH_RADIUS_METERS = 6_371_000;

export function distanceMeters(start: LatLng, end: LatLng): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(end.latitude - start.latitude);
  const longitudeDelta = toRadians(end.longitude - start.longitude);
  const arc =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(start.latitude)) *
      Math.cos(toRadians(end.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc));
}

/** Clockwise degrees from north, in the range 0–360. */
export function bearingDegrees(origin: LatLng, target: LatLng): number {
  const lat1 = (origin.latitude * Math.PI) / 180;
  const lat2 = (target.latitude * Math.PI) / 180;
  const lngDelta = ((target.longitude - origin.longitude) * Math.PI) / 180;
  const y = Math.sin(lngDelta) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lngDelta);
  return normalizeDegrees((Math.atan2(y, x) * 180) / Math.PI);
}

/** Shortest signed turn from heading to bearing. Negative is left, positive is right. */
export function angleDelta(heading: number, bearing: number): number {
  return ((normalizeDegrees(bearing) - normalizeDegrees(heading) + 540) % 360) - 180;
}
