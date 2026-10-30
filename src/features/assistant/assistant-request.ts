import type { AssistantLocation, AssistantPlace } from '@/types/assistant';

export function deviceLocation(
  granted: boolean,
  position: { latitude: number; longitude: number; label?: string } | null,
): AssistantLocation | null {
  if (!granted || !position) return null;
  const { latitude, longitude } = position;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return {
    latitude,
    longitude,
    label: position.label?.trim() || 'Current location',
    source: 'device',
    authorized: true,
  };
}

export function resolvedPlace(
  role: 'pickup' | 'destination',
  label: string,
  coords: { latitude: number; longitude: number } | null,
): AssistantPlace | null {
  const text = label.trim();
  if (!text || text.length > 200 || !coords) return null;
  if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) return null;
  return { role, label: text, latitude: coords.latitude, longitude: coords.longitude };
}
