import { env } from '@/lib/env';
import { MapsApiError } from '@/services/maps/errors';
import type { MapsService } from '@/services/maps/types';
import { toSelectedLocation } from '@/utils/location';
import {
  formatDistance,
  formatDuration,
  haversineRouteEstimate,
} from '@/utils/route';
import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { MapPreviewOptions, RouteEstimate, SelectedLocation } from '@/types/location';

const ATLAS_BASE = 'https://atlas.microsoft.com';

type AzureAddress = {
  freeformAddress?: string;
  streetName?: string;
  municipality?: string;
  countrySubdivision?: string;
};

type AzurePoi = {
  name?: string;
};

type AzureSearchResult = {
  type?: string;
  id?: string;
  score?: number;
  poi?: AzurePoi;
  address?: AzureAddress;
  position?: { lat: number; lon: number };
};

type AzureSearchResponse = {
  summary?: { numResults?: number };
  results?: AzureSearchResult[];
  error?: { message?: string };
};

type AzureRouteResponse = {
  routes?: {
    summary?: {
      lengthInMeters?: number;
      travelTimeInSeconds?: number;
    };
  }[];
  error?: { message?: string };
};

function subscriptionKey(): string {
  const key = env.azureMapsKey.trim();
  if (!key || key.includes('your-azure')) {
    throw new MapsApiError(
      'not_configured',
      'Azure Maps subscription key is not configured. Set EXPO_PUBLIC_AZURE_MAPS_KEY in .env.',
    );
  }
  return key;
}

function azureUrl(path: string, params: Record<string, string>, apiVersion: string): string {
  const search = new URLSearchParams({
    ...params,
    'api-version': apiVersion,
    'subscription-key': subscriptionKey(),
  });
  return `${ATLAS_BASE}${path}?${search}`;
}

async function fetchAzure<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new MapsApiError('network', 'Could not reach Azure Maps. Check your connection.');
  }

  const body = (await response.json()) as T & { error?: { message?: string } };

  if (!response.ok) {
    throw new MapsApiError(
      'api_error',
      body.error?.message ?? `Azure Maps HTTP ${response.status}`,
      String(response.status),
    );
  }

  return body;
}

function formatAzureAddress(address?: AzureAddress, fallback = ''): string {
  if (address?.freeformAddress) {
    return address.freeformAddress;
  }
  const parts = [
    address?.streetName,
    address?.municipality,
    address?.countrySubdivision,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : fallback;
}

function toPosition(result: AzureSearchResult): LatLng | null {
  const lat = result.position?.lat;
  const lon = result.position?.lon;
  if (lat == null || lon == null) {
    return null;
  }
  return { latitude: lat, longitude: lon };
}

function resultLabel(item: AzureSearchResult, fallback: string): string {
  if (item.address?.freeformAddress) {
    return item.address.freeformAddress;
  }
  if (item.poi?.name && item.address?.municipality) {
    return `${item.poi.name}, ${item.address.municipality}`;
  }
  return formatAzureAddress(item.address, fallback);
}

export class AzureMapsProvider implements MapsService {
  readonly providerKind = 'azure' as const;
  readonly isMock = false;

  isConfigured(): boolean {
    try {
      subscriptionKey();
      return true;
    } catch {
      return false;
    }
  }

  async autocomplete(query: string, _sessionToken?: string): Promise<PlacePrediction[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }

    // Fuzzy Search — widely available on Azure Maps Gen2 accounts.
    const url = azureUrl('/search/fuzzy/json', { query: trimmed, limit: '8' }, '1.0');
    const data = await fetchAzure<AzureSearchResponse>(url);

    return (data.results ?? []).flatMap((item) => {
      if (!item.id) {
        return [];
      }
      const label = resultLabel(item, trimmed);
      const municipality = item.address?.municipality ?? item.address?.countrySubdivision ?? '';
      return [
        {
          placeId: item.id,
          primaryText: label,
          secondaryText: municipality,
          description: label,
        },
      ];
    });
  }

  async getPlaceDetails(
    placeId: string,
    _sessionToken?: string,
    queryLabel?: string,
  ): Promise<PlaceDetails | null> {
    const query = queryLabel?.trim();
    if (!query) {
      return null;
    }

    const url = azureUrl(
      '/search/address/json',
      { query, ids: placeId, limit: '1' },
      '1.0',
    );
    const data = await fetchAzure<AzureSearchResponse>(url);
    const result = data.results?.[0];
    const position = result ? toPosition(result) : null;

    if (!result?.id || !position) {
      return null;
    }

    return {
      placeId: result.id,
      name: formatAzureAddress(result.address, 'Selected place'),
      formattedAddress: formatAzureAddress(result.address, 'Selected place'),
      location: position,
    };
  }

  async geocode(address: string): Promise<LatLng | null> {
    const trimmed = address.trim();
    if (!trimmed) {
      return null;
    }

    const url = azureUrl('/search/address/json', { query: trimmed, limit: '1' }, '1.0');
    const data = await fetchAzure<AzureSearchResponse>(url);
    const result = data.results?.[0];
    return result ? toPosition(result) : null;
  }

  async resolveLocation(label: string, placeId?: string): Promise<SelectedLocation> {
    const trimmed = label.trim();
    if (!trimmed) {
      throw new MapsApiError('invalid_coordinates', 'Enter a location.');
    }

    if (placeId) {
      const details = await this.getPlaceDetails(placeId, undefined, trimmed);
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

    const url = azureUrl('/search/address/json', { query: trimmed, limit: '1' }, '1.0');
    const data = await fetchAzure<AzureSearchResponse>(url);
    const result = data.results?.[0];
    const position = result ? toPosition(result) : null;

    if (!result?.id || !position) {
      throw new MapsApiError('zero_results', 'Could not resolve coordinates for this address.');
    }

    return toSelectedLocation(
      {
        placeId: result.id,
        label: formatAzureAddress(result.address, trimmed),
        latitude: position.latitude,
        longitude: position.longitude,
      },
      'geocode',
    );
  }

  async estimateRouteDistance(
    start: SelectedLocation,
    end: SelectedLocation,
  ): Promise<RouteEstimate> {
    const routeQuery = `${start.latitude},${start.longitude}:${end.latitude},${end.longitude}`;
    const url = azureUrl(
      '/route/directions/json',
      { query: routeQuery, travelMode: 'car' },
      '1.0',
    );

    try {
      const data = await fetchAzure<AzureRouteResponse>(url);
      const summary = data.routes?.[0]?.summary;

      if (summary?.lengthInMeters != null) {
        return {
          distanceMeters: summary.lengthInMeters,
          distanceLabel: formatDistance(summary.lengthInMeters),
          durationSeconds: summary.travelTimeInSeconds ?? null,
          durationLabel:
            summary.travelTimeInSeconds != null
              ? formatDuration(summary.travelTimeInSeconds)
              : null,
          method: 'directions',
        };
      }
    } catch {
      // Fall back to haversine when Route API is unavailable or denied.
    }

    return haversineRouteEstimate(start, end);
  }

  getStaticMapPreviewUrl(
    start: SelectedLocation,
    end: SelectedLocation,
    options: MapPreviewOptions = {},
  ): string | null {
    if (!this.isConfigured()) {
      return null;
    }

    const width = options.width ?? 600;
    const height = options.height ?? 240;
    const centerLon = (start.longitude + end.longitude) / 2;
    const centerLat = (start.latitude + end.latitude) / 2;

    const search = new URLSearchParams({
      'api-version': '2024-04-01',
      tilesetId: 'microsoft.base.road',
      zoom: '9',
      center: `${centerLon},${centerLat}`,
      width: String(width),
      height: String(height),
      'subscription-key': subscriptionKey(),
    });

    return `${ATLAS_BASE}/map/static?${search}`;
  }
}
