import { env } from '@/lib/env';
import { AWSMapsProvider } from '@/services/maps/aws-provider';
import { MockMapsProvider } from '@/services/maps/mock-provider';
import type { MapsService } from '@/services/maps/types';

function createMapsService(): MapsService {
  if (env.mapsUseMock) {
    return new MockMapsProvider();
  }

  return new AWSMapsProvider();
}

export const mapsService: MapsService = createMapsService();

export function getMapsProviderLabel(): string {
  switch (mapsService.providerKind) {
    case 'aws':
      return 'AWS Location Service';
    case 'mock':
      return 'Mock (development only)';
    default:
      return 'Not configured';
  }
}

export type { MapsService } from '@/services/maps/types';
export { AWSMapsProvider };
export { MockMapsProvider };
