import { MapsApiError } from '@/services/maps/errors';
import type { MapsService } from '@/services/maps/types';
import { toSelectedLocation } from '@/utils/location';
import { formatDistance, formatDuration, haversineRouteEstimate } from '@/utils/route';
import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { MapPreviewOptions, RouteEstimate, SelectedLocation } from '@/types/location';

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const OSRM_BASE = 'https://router.project-osrm.org';

type NominatimResult = {
  place_id: number;
  licence: string;
  osm_type: string;
  osm_id: number;
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    road?: string;
    suburb?: string;
    city?: string;
    county?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
  boundingbox?: string[];
  type?: string;
  importance?: number;
  icon?: string;
};

type OSRMRoute = {
  code: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: string;
  }[];
  message?: string;
};

/**
 * OpenStreetMap provider using Nominatim for geocoding/search and OSRM for routing.
 * Free and open-source alternative to Azure Maps.
 */
export class OpenStreetMapProvider implements MapsService {
  readonly providerKind = 'openstreetmap' as const;
  readonly isMock = false;

  private readonly userAgent = 'RideLoop/1.0';

  isConfigured(): boolean {
    // OpenStreetMap services are public and don't require API keys
    return true;
  }

  private async fetchNominatim<T>(path: string, params: Record<string, string>): Promise<T> {
    const search = new URLSearchParams({
      ...params,
      format: 'json',
      addressdetails: '1',
    });
    const url = `${NOMINATIM_BASE}${path}?${search}`;

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          'User-Agent': this.userAgent,
        },
      });
    } catch {
      throw new MapsApiError('network', 'Could not reach OpenStreetMap. Check your connection.');
    }

    if (!response.ok) {
      throw new MapsApiError(
        'api_error',
        `OpenStreetMap HTTP ${response.status}`,
        String(response.status),
      );
    }

    return response.json() as Promise<T>;
  }

  private async fetchOSRM<T>(path: string): Promise<T> {
    const url = `${OSRM_BASE}${path}`;

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          'User-Agent': this.userAgent,
        },
      });
    } catch {
      throw new MapsApiError('network', 'Could not reach routing service. Check your connection.');
    }

    if (!response.ok) {
      throw new MapsApiError('api_error', `OSRM HTTP ${response.status}`, String(response.status));
    }

    return response.json() as Promise<T>;
  }

  private formatAddress(result: NominatimResult): string {
    // Use display_name but try to make it more concise
    const parts = result.display_name.split(', ');

    // For most cases, show first 3-4 components
    if (parts.length > 4) {
      return parts.slice(0, 4).join(', ');
    }

    return result.display_name;
  }

  private getSecondaryText(result: NominatimResult): string {
    const addr = result.address;
    if (!addr) return '';

    const parts = [addr.city || addr.county, addr.state].filter(Boolean);

    return parts.join(', ');
  }

  async autocomplete(query: string, _sessionToken?: string): Promise<PlacePrediction[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }

    const results = await this.fetchNominatim<NominatimResult[]>('/search', {
      q: trimmed,
      limit: '8',
    });

    return results.map((item) => ({
      placeId: String(item.place_id),
      primaryText: this.formatAddress(item),
      secondaryText: this.getSecondaryText(item),
      description: item.display_name,
    }));
  }

  async getPlaceDetails(placeId: string, _sessionToken?: string): Promise<PlaceDetails | null> {
    try {
      const result = await this.fetchNominatim<NominatimResult>('/lookup', {
        osm_ids: `N${placeId}`, // Assuming it's a node, might need adjustment
      });

      if (!result) {
        return null;
      }

      const results = Array.isArray(result) ? result : [result];
      const item = results[0];

      if (!item) {
        return null;
      }

      return {
        placeId: String(item.place_id),
        name: this.formatAddress(item),
        formattedAddress: item.display_name,
        location: {
          latitude: parseFloat(item.lat),
          longitude: parseFloat(item.lon),
        },
      };
    } catch {
      return null;
    }
  }

  async geocode(address: string): Promise<LatLng | null> {
    const trimmed = address.trim();
    if (!trimmed) {
      return null;
    }

    const results = await this.fetchNominatim<NominatimResult[]>('/search', {
      q: trimmed,
      limit: '1',
    });

    const result = results[0];
    if (!result) {
      return null;
    }

    return {
      latitude: parseFloat(result.lat),
      longitude: parseFloat(result.lon),
    };
  }

  async reverseGeocode(latitude: number, longitude: number): Promise<SelectedLocation> {
    const result = await this.fetchNominatim<NominatimResult>('/reverse', {
      lat: String(latitude),
      lon: String(longitude),
      zoom: '18',
    });

    if (!result.display_name) {
      throw new MapsApiError('zero_results', 'Could not identify that map location.');
    }

    return toSelectedLocation(
      {
        placeId: `osm-${result.osm_type}-${result.osm_id}`,
        label: this.formatAddress(result),
        latitude: parseFloat(result.lat),
        longitude: parseFloat(result.lon),
      },
      'geocode',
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
            label: details.formattedAddress || details.name || trimmed,
            latitude: details.location.latitude,
            longitude: details.location.longitude,
          },
          'places',
        );
      }
    }

    const results = await this.fetchNominatim<NominatimResult[]>('/search', {
      q: trimmed,
      limit: '1',
    });

    const result = results[0];
    if (!result) {
      throw new MapsApiError('zero_results', 'Could not resolve coordinates for this address.');
    }

    return toSelectedLocation(
      {
        placeId: String(result.place_id),
        label: result.display_name,
        latitude: parseFloat(result.lat),
        longitude: parseFloat(result.lon),
      },
      'geocode',
    );
  }

  async estimateRouteDistance(
    start: SelectedLocation,
    end: SelectedLocation,
  ): Promise<RouteEstimate> {
    try {
      // OSRM route format: /route/v1/{profile}/{coordinates}
      const coords = `${start.longitude},${start.latitude};${end.longitude},${end.latitude}`;
      const path = `/route/v1/driving/${coords}`;

      const data = await this.fetchOSRM<OSRMRoute>(path);

      if (data.code === 'Ok' && data.routes?.[0]) {
        const route = data.routes[0];
        return {
          distanceMeters: route.distance,
          distanceLabel: formatDistance(route.distance),
          durationSeconds: route.duration,
          durationLabel: formatDuration(route.duration),
          method: 'directions',
        };
      }
    } catch (error) {
      // Fall back to haversine when OSRM is unavailable
      console.warn('OSRM routing failed, using haversine estimate:', error);
    }

    return haversineRouteEstimate(start, end);
  }

  getStaticMapPreviewUrl(
    start: SelectedLocation,
    end: SelectedLocation,
    options: MapPreviewOptions = {},
  ): string | null {
    // OpenStreetMap doesn't have an official static map API
    // We can use third-party services like Staticmap or MapBox (requires API key)
    // For now, return null and rely on the haversine estimate display
    // Alternative: Use https://staticmap.openstreetmap.de/ (free but with limitations)

    const width = options.width ?? 600;
    const height = options.height ?? 240;
    const centerLon = (start.longitude + end.longitude) / 2;
    const centerLat = (start.latitude + end.latitude) / 2;

    // Calculate zoom level based on distance
    const deltaLat = Math.abs(start.latitude - end.latitude);
    const deltaLon = Math.abs(start.longitude - end.longitude);
    const maxDelta = Math.max(deltaLat, deltaLon);
    let zoom = 10;
    if (maxDelta < 0.01) zoom = 14;
    else if (maxDelta < 0.05) zoom = 12;
    else if (maxDelta < 0.1) zoom = 11;
    else if (maxDelta < 0.5) zoom = 9;
    else if (maxDelta < 1) zoom = 8;
    else zoom = 7;

    // Using staticmap.openstreetmap.de (free service)
    const markers = `markers=${start.latitude},${start.longitude},red-1|${end.latitude},${end.longitude},blue-2`;

    return `https://staticmap.openstreetmap.de/staticmap.php?center=${centerLat},${centerLon}&zoom=${zoom}&size=${width}x${height}&maptype=mapnik&${markers}`;
  }
}
