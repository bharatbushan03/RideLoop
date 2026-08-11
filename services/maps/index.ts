import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import { env } from '@/lib/env';

/**
 * Google Maps / Places API abstraction.
 * Implementations can swap between Places REST, SDK, or mocks without touching UI.
 */

export type MapsService = {
  autocomplete(query: string, sessionToken?: string): Promise<PlacePrediction[]>;
  getPlaceDetails(placeId: string, sessionToken?: string): Promise<PlaceDetails | null>;
  geocode(address: string): Promise<LatLng | null>;
  isConfigured(): boolean;
};

class GoogleMapsService implements MapsService {
  isConfigured(): boolean {
    return env.googleMapsApiKey.trim().length > 0 && !env.googleMapsApiKey.includes('your-google');
  }

  async autocomplete(query: string, _sessionToken?: string): Promise<PlacePrediction[]> {
    if (!this.isConfigured() || query.trim().length < 2) {
      return [];
    }

    // Pilot stub — wire to Places Autocomplete when keys + billing are ready.
    // Keeping the surface stable so UI can integrate early.
    return [
      {
        placeId: `stub-${query.trim().toLowerCase().replace(/\s+/g, '-')}`,
        primaryText: query.trim(),
        secondaryText: 'Stub prediction — connect Google Places to enable live results',
        description: `${query.trim()} (stub)`,
      },
    ];
  }

  async getPlaceDetails(placeId: string, _sessionToken?: string): Promise<PlaceDetails | null> {
    if (!this.isConfigured()) {
      return null;
    }

    return {
      placeId,
      name: 'Stub place',
      formattedAddress: 'Configure Google Places for live details',
      location: { latitude: 0, longitude: 0 },
    };
  }

  async geocode(_address: string): Promise<LatLng | null> {
    if (!this.isConfigured()) {
      return null;
    }
    return null;
  }
}

export const mapsService: MapsService = new GoogleMapsService();
