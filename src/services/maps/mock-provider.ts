import { MapsApiError } from '@/services/maps/errors';
import type { MapsService } from '@/services/maps/types';
import { toSelectedLocation } from '@/utils/location';
import { haversineRouteEstimate } from '@/utils/route';
import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { RouteEstimate, RouteGeometry, SelectedLocation } from '@/types/location';

/**
 * DEVELOPMENT-ONLY mock maps provider.
 * Returns deterministic Bay Area coordinates for pilot UI work.
 * NEVER enabled when APP_ENV=production.
 */
const MOCK_PLACES: {
  keywords: string[];
  placeId: string;
  label: string;
  latitude: number;
  longitude: number;
}[] = [
  {
    keywords: ['mission', 'mission district'],
    placeId: 'mock-mission-district',
    label: 'Mission District, San Francisco, CA',
    latitude: 37.7599,
    longitude: -122.4148,
  },
  {
    keywords: ['palo alto', 'transit center'],
    placeId: 'mock-palo-alto',
    label: 'Palo Alto Transit Center, Palo Alto, CA',
    latitude: 37.4432,
    longitude: -122.1653,
  },
  {
    keywords: ['financial', 'financial district'],
    placeId: 'mock-financial-district',
    label: 'Financial District, San Francisco, CA',
    latitude: 37.7946,
    longitude: -122.3999,
  },
  {
    keywords: ['fremont', 'bart'],
    placeId: 'mock-fremont-bart',
    label: 'Fremont BART, Fremont, CA',
    latitude: 37.5574,
    longitude: -121.9764,
  },
  {
    keywords: ['san francisco', 'sf'],
    placeId: 'mock-sf',
    label: 'San Francisco, CA',
    latitude: 37.7749,
    longitude: -122.4194,
  },
];

function findMockPlace(query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  return (
    MOCK_PLACES.find((place) => place.keywords.some((keyword) => normalized.includes(keyword))) ??
    MOCK_PLACES.find((place) => place.label.toLowerCase().includes(normalized)) ??
    null
  );
}

function mockPlaceIdFromQuery(query: string): string {
  return `mock-${query.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 48)}`;
}

export class MockMapsProvider implements MapsService {
  readonly providerKind = 'mock' as const;
  readonly isMock = true;

  isConfigured(): boolean {
    return true;
  }

  async autocomplete(query: string, _sessionToken?: string): Promise<PlacePrediction[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }

    const matches = MOCK_PLACES.filter((place) => {
      const q = trimmed.toLowerCase();
      return (
        place.label.toLowerCase().includes(q) ||
        place.keywords.some((keyword) => keyword.includes(q) || q.includes(keyword))
      );
    });

    const results: PlacePrediction[] = matches.map((place) => ({
      placeId: place.placeId,
      primaryText: place.label,
      secondaryText: 'MOCK — development only',
      description: `${place.label} (mock)`,
    }));

    if (results.length === 0) {
      results.push({
        placeId: mockPlaceIdFromQuery(trimmed),
        primaryText: trimmed,
        secondaryText: 'MOCK — no exact match; uses geocoded stub coords',
        description: `${trimmed} (mock fallback)`,
      });
    }

    return results;
  }

  async getPlaceDetails(placeId: string, _sessionToken?: string): Promise<PlaceDetails | null> {
    const known = MOCK_PLACES.find((place) => place.placeId === placeId);
    if (known) {
      return {
        placeId: known.placeId,
        name: known.label,
        formattedAddress: known.label,
        location: { latitude: known.latitude, longitude: known.longitude },
      };
    }

    if (!placeId.startsWith('mock-')) {
      return null;
    }

    const label = placeId.replace(/^mock-/, '').replace(/-/g, ' ');
    const fallback = findMockPlace(label);
    const latitude = fallback?.latitude ?? 37.7749;
    const longitude = fallback?.longitude ?? -122.4194;

    return {
      placeId,
      name: label,
      formattedAddress: `${label} (mock)`,
      location: { latitude, longitude },
    };
  }

  async geocode(address: string): Promise<LatLng | null> {
    const match = findMockPlace(address);
    if (match) {
      return { latitude: match.latitude, longitude: match.longitude };
    }
    return { latitude: 37.7749, longitude: -122.4194 };
  }

  async reverseGeocode(latitude: number, longitude: number): Promise<SelectedLocation> {
    return toSelectedLocation(
      {
        placeId: `mock-map-${latitude.toFixed(5)}-${longitude.toFixed(5)}`,
        label: `Map pin (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`,
        latitude,
        longitude,
      },
      'mock',
    );
  }

  async resolveLocation(label: string, placeId?: string): Promise<SelectedLocation> {
    const trimmed = label.trim();
    if (!trimmed) {
      throw new MapsApiError('invalid_coordinates', 'Enter a location.');
    }

    if (placeId) {
      const details = await this.getPlaceDetails(placeId);
      if (details) {
        return toSelectedLocation(
          {
            placeId: details.placeId,
            label: details.formattedAddress || details.name,
            latitude: details.location.latitude,
            longitude: details.location.longitude,
          },
          'mock',
        );
      }
    }

    const match = findMockPlace(trimmed);
    if (match) {
      return toSelectedLocation(
        {
          placeId: match.placeId,
          label: match.label,
          latitude: match.latitude,
          longitude: match.longitude,
        },
        'mock',
      );
    }

    const geocoded = await this.geocode(trimmed);
    if (!geocoded) {
      throw new MapsApiError('zero_results', 'Mock provider could not resolve this location.');
    }

    return toSelectedLocation(
      {
        placeId: mockPlaceIdFromQuery(trimmed),
        label: `${trimmed} (mock)`,
        latitude: geocoded.latitude,
        longitude: geocoded.longitude,
      },
      'mock',
    );
  }

  async estimateRouteDistance(
    start: SelectedLocation,
    end: SelectedLocation,
  ): Promise<RouteEstimate> {
    return haversineRouteEstimate(start, end);
  }

  async getRouteGeometry(
    start: SelectedLocation,
    end: SelectedLocation,
  ): Promise<RouteGeometry> {
    return {
      coordinates: [
        [start.longitude, start.latitude],
        [end.longitude, end.latitude],
      ],
      method: 'straight-line',
    };
  }
}
