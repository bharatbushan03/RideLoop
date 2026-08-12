import { mapsService } from '@/services/maps';
import type { LatLng } from '@/types';
import { isValidCoordinates } from '@/utils/rides';

export async function resolvePlaceCoordinates(
  label: string,
  placeId?: string,
): Promise<{ ok: true; location: LatLng; label: string } | { ok: false; message: string }> {
  const trimmed = label.trim();
  if (!trimmed) {
    return { ok: false, message: 'Enter a location.' };
  }

  if (!mapsService.isConfigured()) {
    return {
      ok: false,
      message: 'Maps is not configured. Add EXPO_PUBLIC_GOOGLE_MAPS_API_KEY to publish or search by place.',
    };
  }

  if (placeId) {
    const details = await mapsService.getPlaceDetails(placeId);
    if (details && isValidCoordinates(details.location.latitude, details.location.longitude)) {
      return {
        ok: true,
        location: details.location,
        label: details.formattedAddress || details.name || trimmed,
      };
    }
  }

  const geocoded = await mapsService.geocode(trimmed);
  if (geocoded && isValidCoordinates(geocoded.latitude, geocoded.longitude)) {
    return { ok: true, location: geocoded, label: trimmed };
  }

  return {
    ok: false,
    message: 'Could not resolve coordinates for this location. Connect live Google Places or enter a valid address.',
  };
}
