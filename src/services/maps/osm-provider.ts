import { MapsApiError } from '@/services/maps/errors';
import type { MapsService } from '@/services/maps/types';
import { haversineRouteEstimate } from '@/utils/route';
import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { MapPreviewOptions, RouteEstimate, SelectedLocation } from '@/types/location';

const PHOTON_BASE = 'https://photon.komoot.io';
const OSRM_BASE = 'https://router.project-osrm.org';

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    name?: string;
    street?: string;
    city?: string;
    state?: string;
    country?: string;
  };
};

type PhotonResponse = {
  features?: PhotonFeature[];
};

function featureLabel(feature: PhotonFeature): string {
  const properties = feature.properties ?? {};
  const parts = [properties.name, properties.street, properties.city, properties.state, properties.country]
    .map((part) => part?.trim())
    .filter((part, index, all): part is string => Boolean(part) && all.indexOf(part) === index);
  return parts.join(', ') || 'Selected location';
}

function featureCoordinate(feature: PhotonFeature): LatLng | null {
  const [longitude, latitude] = feature.geometry?.coordinates ?? [];
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    return null;
  }
  return { latitude, longitude };
}

function storedCoordinate(placeId: string | undefined): LatLng | null {
  const match = placeId?.match(/^photon:(-?\d+(?:\.\d+)?):(-?\d+(?:\.\d+)?)$/);
  if (!match) {
    return null;
  }
  return { latitude: Number(match[1]), longitude: Number(match[2]) };
}

export class OSMMapsProvider implements MapsService {
  readonly providerKind = 'osm' as const;
  readonly isMock = false;

  isConfigured(): boolean {
    return true;
  }

  private async photon(path: string, params: Record<string, string>): Promise<PhotonFeature[]> {
    const searchParams = new URLSearchParams({ lang: 'en', ...params });
    const response = await fetch(`${PHOTON_BASE}${path}?${searchParams}`);
    if (!response.ok) {
      throw new MapsApiError('api_error', `Map search failed: ${response.status} ${response.statusText}`);
    }
    const data = (await response.json()) as PhotonResponse;
    return data.features ?? [];
  }

  async autocomplete(query: string): Promise<PlacePrediction[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }

    const features = await this.photon('/api/', { q: trimmed, limit: '5' });
    return features.flatMap((feature) => {
      const location = featureCoordinate(feature);
      if (!location) {
        return [];
      }
      const label = featureLabel(feature);
      return [
        {
          placeId: `photon:${location.latitude}:${location.longitude}`,
          primaryText: feature.properties?.name || feature.properties?.street || label,
          secondaryText: [feature.properties?.city, feature.properties?.state].filter(Boolean).join(', '),
          description: label,
        },
      ];
    });
  }

  async getPlaceDetails(placeId: string): Promise<PlaceDetails | null> {
    const location = storedCoordinate(placeId);
    if (!location) {
      return null;
    }
    return {
      placeId,
      name: 'Selected location',
      formattedAddress: 'Selected location',
      location,
    };
  }

  async geocode(address: string): Promise<LatLng | null> {
    const trimmed = address.trim();
    if (!trimmed) {
      return null;
    }
    const features = await this.photon('/api/', { q: trimmed, limit: '1' });
    const feature = features[0];
    return feature ? featureCoordinate(feature) : null;
  }

  async reverseGeocode(latitude: number, longitude: number): Promise<SelectedLocation> {
    const features = await this.photon('/reverse', {
      lat: latitude.toString(),
      lon: longitude.toString(),
    });
    const feature = features[0];
    if (!feature) {
      throw new MapsApiError('zero_results', 'Could not identify that map location.');
    }

    return {
      placeId: `photon:${latitude}:${longitude}`,
      label: featureLabel(feature),
      latitude,
      longitude,
      source: 'osm',
    };
  }

  async resolveLocation(label: string, placeId?: string): Promise<SelectedLocation> {
    const stored = storedCoordinate(placeId);
    if (stored) {
      return {
        placeId: placeId ?? `photon:${stored.latitude}:${stored.longitude}`,
        label: label.trim() || 'Selected location',
        latitude: stored.latitude,
        longitude: stored.longitude,
        source: 'osm',
      };
    }

    const trimmed = label.trim();
    if (!trimmed) {
      throw new MapsApiError('invalid_coordinates', 'Enter a location.');
    }

    const location = await this.geocode(trimmed);
    if (!location) {
      throw new MapsApiError('zero_results', 'Could not resolve this location with OpenStreetMap.');
    }

    return {
      placeId: `photon:${location.latitude}:${location.longitude}`,
      label: trimmed,
      latitude: location.latitude,
      longitude: location.longitude,
      source: 'osm',
    };
  }

  async estimateRouteDistance(start: SelectedLocation, end: SelectedLocation): Promise<RouteEstimate> {
    try {
      const response = await fetch(
        `${OSRM_BASE}/route/v1/driving/${start.longitude},${start.latitude};${end.longitude},${end.latitude}?overview=false`,
      );
      if (response.ok) {
        const data = (await response.json()) as {
          code?: string;
          routes?: { distance?: number; duration?: number }[];
        };
        const route = data.code === 'Ok' ? data.routes?.[0] : undefined;
        if (route?.distance && route.distance > 0) {
          const distanceMeters = route.distance;
          const durationSeconds = route.duration ? Math.round(route.duration) : null;
          const minutes = durationSeconds ? Math.max(1, Math.round(durationSeconds / 60)) : null;
          return {
            distanceMeters,
            distanceLabel: `${(distanceMeters / 1000).toFixed(1)} km`,
            durationSeconds,
            durationLabel: minutes ? `${minutes} min` : null,
            method: 'directions',
          };
        }
      }
    } catch {
      // Road routing is optional. The straight-line estimate still lets the form continue.
    }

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
