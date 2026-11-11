import { env } from '@/lib/env';
import { AZURE_MAPS_INDIA_BIAS, mapGatewayUrl } from '@/services/maps/azure-maps';
import { MapsApiError } from '@/services/maps/errors';
import type { MapsService } from '@/services/maps/types';
import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { RouteEstimate, RouteGeometry, SelectedLocation } from '@/types/location';
import { formatDistance, formatDuration, haversineRouteEstimate } from '@/utils/route';

type AzureSearchResult = {
  id?: string;
  poi?: { name?: string };
  address?: { freeformAddress?: string };
  position?: { lat?: number; lon?: number };
};

type AzureSearchResponse = { results?: AzureSearchResult[] };

type AzureReverseResponse = {
  addresses?: Array<{
    address?: { freeformAddress?: string };
    position?: string | { lat?: number; lon?: number };
  }>;
};

type AzureRouteSummary = {
  lengthInMeters?: number;
  travelTimeInSeconds?: number;
};

type AzureRoutePoint = { latitude?: number; longitude?: number };
type AzureRoute = {
  summary?: AzureRouteSummary;
  legs?: { points?: AzureRoutePoint[] }[];
};

const PLACE_PREFIX = 'azure:';

function resultLabel(result: AzureSearchResult): string {
  const name = result.poi?.name?.trim();
  const address = result.address?.freeformAddress?.trim();
  if (name && address && !address.toLowerCase().startsWith(name.toLowerCase())) {
    return `${name}, ${address}`;
  }
  return address || name || 'Selected location';
}

function positionOf(result: AzureSearchResult): LatLng | null {
  const latitude = result.position?.lat;
  const longitude = result.position?.lon;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
  return { latitude, longitude };
}

function placeIdFor(result: AzureSearchResult, location: LatLng): string {
  const id = result.id?.trim();
  return `${PLACE_PREFIX}${id || `${location.latitude},${location.longitude}`}`;
}

/** Azure Route reports length in meters and travel time in seconds. */
export function azureRouteSummaryToEstimate(summary?: AzureRouteSummary): RouteEstimate | null {
  if (!summary || typeof summary.lengthInMeters !== 'number' || summary.lengthInMeters <= 0) {
    return null;
  }

  const durationSeconds =
    typeof summary.travelTimeInSeconds === 'number' && summary.travelTimeInSeconds >= 0
      ? Math.round(summary.travelTimeInSeconds)
      : null;

  return {
    distanceMeters: summary.lengthInMeters,
    distanceLabel: formatDistance(summary.lengthInMeters),
    durationSeconds,
    durationLabel: durationSeconds === null ? null : formatDuration(durationSeconds),
    method: 'directions',
  };
}

export class AzureMapsProvider implements MapsService {
  readonly providerKind = 'azure' as const;
  readonly isMock = false;
  private readonly headers = { Accept: 'application/json' };
  private readonly places = new Map<string, PlaceDetails>();

  isConfigured(): boolean {
    return env.apiUrl.trim().length > 0;
  }

  private url(path: string, params: Record<string, string | number | boolean>): string {
    return mapGatewayUrl(env.apiUrl, path, params);
  }

  private remember(details: PlaceDetails): void {
    if (this.places.size > 40) {
      const oldest = this.places.keys().next().value;
      if (oldest) this.places.delete(oldest);
    }
    this.places.set(details.placeId, details);
  }

  private async azureGet<T>(path: string, params: Record<string, string | number | boolean>): Promise<T> {
    let response: Response;
    try {
      response = await fetch(this.url(path, params), { headers: this.headers });
    } catch {
      throw new MapsApiError('api_error', 'Azure Maps request failed');
    }
    if (!response.ok) {
      throw new MapsApiError('api_error', await azureFailureMessage(response));
    }
    return (await response.json()) as T;
  }

  async autocomplete(query: string): Promise<PlacePrediction[]> {
    if (!this.isConfigured()) return [];

    const trimmed = query.trim();
    if (trimmed.length < 2) return [];

    const data = await this.azureGet<AzureSearchResponse>('/search/fuzzy/json', {
      query: trimmed,
      typeahead: true,
      limit: 5,
      countrySet: 'IN',
      lat: AZURE_MAPS_INDIA_BIAS.latitude,
      lon: AZURE_MAPS_INDIA_BIAS.longitude,
      language: 'en-US',
    });

    return (data.results ?? []).flatMap((result) => {
      const location = positionOf(result);
      if (!location) return [];
      const description = resultLabel(result);
      const placeId = placeIdFor(result, location);
      const name = result.poi?.name?.trim() || description;
      this.remember({
        placeId,
        name,
        formattedAddress: description,
        location,
      });
      return [
        {
          placeId,
          primaryText: name,
          secondaryText: result.address?.freeformAddress || '',
          description,
        },
      ];
    });
  }

  async getPlaceDetails(placeId: string): Promise<PlaceDetails | null> {
    if (!this.isConfigured() || !placeId.startsWith(PLACE_PREFIX)) return null;

    const cached = this.places.get(placeId);
    if (cached) return cached;

    const raw = placeId.slice(PLACE_PREFIX.length);
    const coordinates = raw.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
    if (!coordinates) return null;

    const latitude = Number(coordinates[1]);
    const longitude = Number(coordinates[2]);
    const resolved = await this.reverseGeocode(latitude, longitude);
    const details: PlaceDetails = {
      placeId,
      name: resolved.label,
      formattedAddress: resolved.label,
      location: { latitude: resolved.latitude, longitude: resolved.longitude },
    };
    this.remember(details);
    return details;
  }

  async geocode(address: string): Promise<LatLng | null> {
    if (!this.isConfigured()) return null;

    const trimmed = address.trim();
    if (trimmed.length < 2) return null;

    const data = await this.azureGet<AzureSearchResponse>('/search/fuzzy/json', {
      query: trimmed,
      limit: 1,
      countrySet: 'IN',
      lat: AZURE_MAPS_INDIA_BIAS.latitude,
      lon: AZURE_MAPS_INDIA_BIAS.longitude,
      language: 'en-US',
    });
    const first = data.results?.[0];
    return first ? positionOf(first) : null;
  }

  async reverseGeocode(latitude: number, longitude: number): Promise<SelectedLocation> {
    if (!this.isConfigured()) {
      throw new MapsApiError('not_configured', 'Azure Maps is not configured');
    }

    const data = await this.azureGet<AzureReverseResponse>('/search/address/reverse/json', {
      query: `${latitude},${longitude}`,
      language: 'en-US',
    });
    const address = data.addresses?.[0];
    if (!address) {
      throw new MapsApiError('zero_results', 'Could not identify that map location.');
    }

    const parsed = parseReversePosition(address.position);
    return {
      placeId: `${PLACE_PREFIX}${parsed?.latitude ?? latitude},${parsed?.longitude ?? longitude}`,
      label: address.address?.freeformAddress?.trim() || 'Selected location',
      latitude: parsed?.latitude ?? latitude,
      longitude: parsed?.longitude ?? longitude,
      source: 'azure',
    };
  }

  async resolveLocation(label: string, placeId?: string): Promise<SelectedLocation> {
    const trimmed = label.trim();
    if (!trimmed) {
      throw new MapsApiError('invalid_coordinates', 'Enter a location.');
    }

    if (placeId?.startsWith(PLACE_PREFIX)) {
      const details = await this.getPlaceDetails(placeId);
      if (details) {
        return {
          placeId,
          label: details.formattedAddress,
          ...details.location,
          source: 'azure',
        };
      }
    }

    const location = await this.geocode(trimmed);
    if (!location) {
      throw new MapsApiError('zero_results', 'Could not resolve this location with Azure Maps.');
    }

    return {
      placeId: placeId || `${PLACE_PREFIX}${trimmed.replace(/\s+/g, '-').slice(0, 48)}`,
      label: trimmed,
      ...location,
      source: 'azure',
    };
  }

  async estimateRouteDistance(start: SelectedLocation, end: SelectedLocation): Promise<RouteEstimate> {
    if (!this.isConfigured()) {
      return haversineRouteEstimate(start, end);
    }

    try {
      const data = await this.azureGet<{ routes?: { summary?: AzureRouteSummary }[] }>(
        '/route/directions/json',
        {
          query: `${start.latitude},${start.longitude}:${end.latitude},${end.longitude}`,
          travelMode: 'car',
          routeType: 'shortest',
        },
      );
      const estimate = azureRouteSummaryToEstimate(data.routes?.[0]?.summary);
      if (estimate) return estimate;
    } catch {
      // Routing failed, fall back to a straight-line estimate.
    }

    return haversineRouteEstimate(start, end);
  }

  async getRouteGeometry(
    start: SelectedLocation,
    end: SelectedLocation,
  ): Promise<RouteGeometry> {
    const straightLine: RouteGeometry = {
      coordinates: [
        [start.longitude, start.latitude],
        [end.longitude, end.latitude],
      ],
      method: 'straight-line',
    };

    if (!this.isConfigured()) return straightLine;

    try {
      const data = await this.azureGet<{ routes?: AzureRoute[] }>('/route/directions/json', {
        query: `${start.latitude},${start.longitude}:${end.latitude},${end.longitude}`,
        travelMode: 'car',
        routeType: 'shortest',
        routeRepresentation: 'polyline',
      });
      const coordinates =
        data.routes?.[0]?.legs
          ?.flatMap((leg) => leg.points ?? [])
          .filter(
            (point): point is { latitude: number; longitude: number } =>
              typeof point.latitude === 'number' && typeof point.longitude === 'number',
          )
          .map((point) => [point.longitude, point.latitude] as [number, number]) ?? [];
      if (coordinates.length >= 2) {
        return { coordinates, method: 'directions' };
      }
    } catch {
      // Keep the map usable when the routing provider is unavailable.
    }

    return straightLine;
  }
}

function parseReversePosition(
  position: string | { lat?: number; lon?: number } | undefined,
): LatLng | null {
  if (!position) return null;
  if (typeof position === 'string') {
    const [latitudeText, longitudeText] = position.split(',');
    const latitude = Number(latitudeText);
    const longitude = Number(longitudeText);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return { latitude, longitude };
  }
  if (typeof position.lat !== 'number' || typeof position.lon !== 'number') return null;
  return { latitude: position.lat, longitude: position.lon };
}

async function azureFailureMessage(response: Response): Promise<string> {
  const fallback = `Azure Maps request failed (${response.status}).`;
  try {
    const body = (await response.json()) as { error?: { message?: unknown }; message?: unknown };
    const message = body.error?.message ?? body.message;
    if (typeof message === 'string' && message.trim()) {
      return `Azure Maps request failed (${response.status}): ${message.trim()}`;
    }
  } catch {
    // Azure sometimes returns an empty or non-JSON error body.
  }
  return fallback;
}
