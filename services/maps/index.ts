import { env } from '@/lib/env';
import { MockMapsProvider } from '@/services/maps/mock-provider';
import { OpenStreetMapProvider } from '@/services/maps/openstreetmap-provider';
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
      'Maps is not configured. Enable EXPO_PUBLIC_MAPS_USE_MOCK=true for local development.',
    );
  }

  async estimateRouteDistance(): Promise<never> {
    throw new Error('Maps is not configured.');
  }

  getStaticMapPreviewUrl(): null {
    return null;
  }
}

function shouldUseMockProvider(): boolean {
  if (env.appEnv === 'production') {
    return false;
  }
  return env.mapsUseMock;
}

function createMapsService(): MapsService {
  if (shouldUseMockProvider()) {
    return new MockMapsProvider();
  }

  // OpenStreetMap doesn't require API keys, so always use it in production
  const osm = new OpenStreetMapProvider();
  if (osm.isConfigured()) {
    return osm;
  }

  return new UnconfiguredMapsProvider();
}

export const mapsService: MapsService = createMapsService();

export function getMapsProviderLabel(): string {
  switch (mapsService.providerKind) {
    case 'openstreetmap':
      return 'OpenStreetMap';
    case 'mock':
      return 'Mock (development only)';
    default:
      return 'Not configured';
  }
}

export type { MapsService } from '@/services/maps/types';
export { MockMapsProvider, OpenStreetMapProvider };
