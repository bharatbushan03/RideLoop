import { mapsService } from '@/services/maps';
import type { SelectedLocation } from '@/types/location';

export async function resolveSelectedLocation(
  label: string,
  placeId?: string,
): Promise<{ ok: true; location: SelectedLocation } | { ok: false; message: string }> {
  try {
    const location = await mapsService.resolveLocation(label, placeId);
    return { ok: true, location };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not resolve location.';
    return { ok: false, message };
  }
}

/** @deprecated Use SelectedLocation from mapsService.resolveLocation directly. */
export async function resolvePlaceCoordinates(
  label: string,
  placeId?: string,
): Promise<
  | { ok: true; location: { latitude: number; longitude: number }; label: string }
  | { ok: false; message: string }
> {
  const result = await resolveSelectedLocation(label, placeId);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    location: {
      latitude: result.location.latitude,
      longitude: result.location.longitude,
    },
    label: result.location.label,
  };
}
