import { env } from '@/lib/env';
import { OSMMapsProvider } from '@/services/maps/osm-provider';
import { MockMapsProvider } from '@/services/maps/mock-provider';
import type { MapsService } from '@/services/maps/types';

function createMapsService(): MapsService {
  if (env.mapsUseMock) {
    return new MockMapsProvider();
  }

  return new OSMMapsProvider();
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
export { OSMMapsProvider };
export { MockMapsProvider };
