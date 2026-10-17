import { env } from '@/lib/env';
import { GoogleMapsProvider } from '@/services/maps/google-provider';
import { OSMMapsProvider } from '@/services/maps/osm-provider';
import { MockMapsProvider } from '@/services/maps/mock-provider';
import type { MapsService } from '@/services/maps/types';

class UnconfiguredMapsProvider implements MapsService {
  readonly providerKind = 'none' as const;
  readonly isMock = false;

  isConfigured(): boolean {
    return false;
  }

  async autocomplete(): Promise<never[]> {
    return [];
  }

  async getPlaceDetails(): Promise<null> {
    return null;
  }

  async geocode(): Promise<null> {
    return null;
  }

  async reverseGeocode(): Promise<never> {
    throw new Error('Maps is not configured.');
  }

  async resolveLocation(): Promise<never> {
    throw new Error(
      'Maps is not configured. Enable MAPS_USE_MOCK=true for local development.',
    );
  }

  async estimateRouteDistance(): Promise<never> {
    throw new Error('Maps is not configured.');
  }

  getStaticMapPreviewUrl(): null {
    return null;
  }
}

function createMapsService(): MapsService {
  if (env.mapsUseMock) {
    return new MockMapsProvider();
  }

  if (env.mapsUseOsm || !env.googleMapsApiKey) {
    return new OSMMapsProvider();
  }

  const google = new GoogleMapsProvider();
  if (google.isConfigured()) {
    return google;
  }

  return new UnconfiguredMapsProvider();
}

export const mapsService: MapsService = createMapsService();

export function getMapsProviderLabel(): string {
  switch (mapsService.providerKind) {
    case 'google':
      return 'Google Maps';
    case 'osm':
      return 'OpenStreetMap';
    case 'mock':
      return 'Mock (development only)';
    default:
      return 'Not configured';
  }
}

export type { MapsService } from '@/services/maps/types';
export { GoogleMapsProvider };
export { OSMMapsProvider };
export { MockMapsProvider };
