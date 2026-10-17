import type { SelectedLocation } from '@/types/location';

export function isValidCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

export function assertValidCoordinates(lat: number, lng: number): void {
  if (!isValidCoordinates(lat, lng)) {
    throw new Error('Invalid coordinates — location must be resolved via Places or Geocoding.');
  }
}

export function toSelectedLocation(
  details: {
    placeId: string;
    label: string;
    latitude: number;
    longitude: number;
  },
  source: SelectedLocation['source'],
): SelectedLocation {
  assertValidCoordinates(details.latitude, details.longitude);
  return {
    placeId: details.placeId,
    label: details.label,
    latitude: details.latitude,
    longitude: details.longitude,
    source,
  };
}

export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
