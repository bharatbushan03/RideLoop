import { env } from '@/lib/env';
import { mapGatewayUrl } from '@/services/maps/azure-maps';
import type { LatLng } from '@/services/navigation/geo';
import { parseAzureRoute, type DrivingGuidance } from '@/services/navigation/guidance-model';

export async function fetchDrivingGuidance(
  origin: LatLng,
  destination: LatLng,
): Promise<DrivingGuidance | null> {
  if (!env.apiUrl.trim()) return null;

  const url = mapGatewayUrl(env.apiUrl, '/route/directions/json', {
    query: `${origin.latitude},${origin.longitude}:${destination.latitude},${destination.longitude}`,
    travelMode: 'car',
    instructionsType: 'text',
    routeRepresentation: 'polyline',
  });

  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    return parseAzureRoute(await response.json());
  } catch {
    return null;
  }
}
