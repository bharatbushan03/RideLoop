import { env } from '@/lib/env';
import { AzureMapsProvider } from '@/services/maps/azure-provider';
import { MockMapsProvider } from '@/services/maps/mock-provider';
import type { MapsService } from '@/services/maps/types';

function createMapsService(): MapsService {
  if (env.mapsUseMock) {
    return new MockMapsProvider();
  }

  return new AzureMapsProvider();
}

export const mapsService: MapsService = createMapsService();

export function getMapsProviderLabel(): string {
  switch (mapsService.providerKind) {
    case 'azure':
      return 'Azure Maps';
    case 'mock':
      return 'Mock (development only)';
    default:
      return 'Not configured';
  }
}

export type { MapsService } from '@/services/maps/types';
export { AzureMapsProvider };
export { MockMapsProvider };
