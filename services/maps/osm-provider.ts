import { MapsApiError } from '@/services/maps/errors';
import type { MapsService } from '@/services/maps/types';
import { haversineRouteEstimate } from '@/utils/route';
import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { MapPreviewOptions, RouteEstimate, SelectedLocation } from '@/types/location';

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const DEFAULT_USER_AGENT = 'RideLoop/1.0.0 (contact@rideloop.app)';

type OSMPlace = {
  place_id: string;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    road?: string;
    house_number?: string;
  };
};

function formatDisplayName(display_name: string): string {
  return display_name.split(',')[0] || display_name;
}

export class OSMMapsProvider implements MapsService {
  readonly providerKind = 'osm' as const;
  readonly isMock = false;

  isConfigured(): boolean {
    return true;
  }

  private async request<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const searchParams = new URLSearchParams({
      format: 'json',
      limit: '1',
      ...params,
    });

    const response = await fetch(`${NOMINATIM_BASE}${path}?${searchParams}`, {
      headers: {
        'User-Agent': DEFAULT_USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    if (!response.ok) {
      throw new MapsApiError(
        'api_error',
        `OSM API request failed: ${response.status} ${response.statusText}`,
      );
    }

    const data = (await response.json()) as T;
    return data;
  }

  private async requestMany<T>(
    path: string,
    params: Record<string, string> = {},
    limit = 5,
  ): Promise<T[]> {
    const searchParams = new URLSearchParams({
      format: 'json',
      limit: limit.toString(),
      ...params,
    });

    const response = await fetch(`${NOMINATIM_BASE}${path}?${searchParams}`, {
      headers: {
        'User-Agent': DEFAULT_USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    if (!response.ok) {
      throw new MapsApiError(
        'api_error',
        `OSM API request failed: ${response.status} ${response.statusText}`,
      );
    }

    const data = await response.json();
    return data as T[];
  }

  async autocomplete(query: string): Promise<PlacePrediction[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }

    const results = await this.requestMany<{
      place_id: string;
      display_name: string;
      lat: string;
      lon: string;
    }>('/search', { q: trimmed });

    return results.slice(0, 5).map((place) => ({
      placeId: place.place_id.toString(),
      primaryText: formatDisplayName(place.display_name),
      secondaryText: 'OSM',
      description: place.display_name,
    }));
  }

  async getPlaceDetails(placeId: string): Promise<PlaceDetails | null> {
    const results = await this.request<OSMPlace[]>('/lookup', { oids: placeId });
    const place = results[0];

    if (!place) {
      return null;
    }

    const formattedAddress = place.display_name;

    return {
      placeId: place.place_id.toString(),
      name: formatDisplayName(formattedAddress),
      formattedAddress,
      location: {
        latitude: parseFloat(place.lat),
        longitude: parseFloat(place.lon),
      },
    };
  }

  async geocode(address: string): Promise<LatLng | null> {
    const trimmed = address.trim();
    if (!trimmed) {
      return null;
    }

    const results = await this.request<OSMPlace[]>('/search', { q: trimmed });
    if (results.length === 0) {
      return null;
    }

    const place = results[0];
    if (!place) {
      return null;
    }

    return {
      latitude: parseFloat(place.lat),
      longitude: parseFloat(place.lon),
    };
  }

  async reverseGeocode(latitude: number, longitude: number): Promise<SelectedLocation> {
    const results = await this.request<OSMPlace>('/reverse', {
      lat: latitude.toString(),
      lon: longitude.toString(),
    });
    const place = results;

    if (!place) {
      throw new MapsApiError('zero_results', 'Could not identify that map location.');
    }

    return {
      placeId: place.place_id.toString(),
      label: place.display_name,
      latitude,
      longitude,
      source: 'osm',
    };
  }

  async resolveLocation(label: string, _placeId?: string): Promise<SelectedLocation> {
    const trimmed = label.trim();
    if (!trimmed) {
      throw new MapsApiError('invalid_coordinates', 'Enter a location.');
    }

    const location = await this.geocode(trimmed);
    if (!location) {
      throw new MapsApiError('zero_results', 'Could not resolve this location with OpenStreetMap.');
    }

    return {
      placeId: `osm-${location.latitude}-${location.longitude}`,
      label,
      latitude: location.latitude,
      longitude: location.longitude,
      source: 'osm',
    };
  }

  async estimateRouteDistance(
    start: SelectedLocation,
    end: SelectedLocation,
  ): Promise<RouteEstimate> {
    return haversineRouteEstimate(start, end);
  }

  getStaticMapPreviewUrl(
    _start: SelectedLocation,
    _end: SelectedLocation,
    _options: MapPreviewOptions = {},
  ): null {
    return null;
  }
}
