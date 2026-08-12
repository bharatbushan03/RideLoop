import { env } from '@/lib/env';
import { AzureMapsProvider } from '@/services/maps/azure-provider';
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

  async resolveLocation(): Promise<never> {
    throw new Error(
      'Maps is not configured. Set EXPO_PUBLIC_AZURE_MAPS_KEY or enable EXPO_PUBLIC_MAPS_USE_MOCK=true for local development.',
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
  if (env.mapsUseMock) {
    return true;
  }
  const hasAzureKey =
    env.azureMapsKey.trim().length > 0 && !env.azureMapsKey.includes('your-azure');
  return env.isDev && !hasAzureKey;
}

function createMapsService(): MapsService {
  if (shouldUseMockProvider()) {
    return new MockMapsProvider();
  }

  const azure = new AzureMapsProvider();
  if (azure.isConfigured()) {
    return azure;
  }

  return new UnconfiguredMapsProvider();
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

export { AzureMapsProvider, MockMapsProvider };
export type { MapsService } from '@/services/maps/types';
