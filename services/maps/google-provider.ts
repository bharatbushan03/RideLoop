import { env } from '@/lib/env';
import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { MapPreviewOptions, RouteEstimate, SelectedLocation } from '@/types/location';
import { MapsApiError } from '@/services/maps/errors';
import type { MapsService } from '@/services/maps/types';

const PLACES_BASE = 'https://places.googleapis.com/v1';

type GooglePrediction = {
  placeId: string;
  text?: { text?: string };
  structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
};

type GooglePlace = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
};

type AutocompleteResponse = {
  suggestions?: Array<{ placePrediction?: GooglePrediction }>;
};

type GoogleErrorResponse = {
  error?: { message?: string };
};

type GeocodeResult = {
  place_id?: string;
  formatted_address?: string;
  geometry?: { location?: { lat: number; lng: number } };
};

type GeocodeResponse = {
  results?: GeocodeResult[];
  status?: string;
  error_message?: string;
};

function haversineMeters(start: SelectedLocation, end: SelectedLocation): number {
  const earthRadiusMeters = 6371000;
  const latitudeDelta = ((end.latitude - start.latitude) * Math.PI) / 180;
  const longitudeDelta = ((end.longitude - start.longitude) * Math.PI) / 180;
  const startLatitude = (start.latitude * Math.PI) / 180;
  const endLatitude = (end.latitude * Math.PI) / 180;
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(startLatitude) * Math.cos(endLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export class GoogleMapsProvider implements MapsService {
  readonly providerKind = 'google' as const;
  readonly isMock = false;

  isConfigured(): boolean {
    return env.googlePlacesApiKey.length > 0;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {},
    fieldMask?: string,
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${PLACES_BASE}${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.googlePlacesApiKey,
          ...(fieldMask ? { 'X-Goog-FieldMask': fieldMask } : {}),
          ...options.headers,
        },
      });
    } catch {
      throw new MapsApiError('network', 'Could not reach Google Maps. Check your connection.');
    }

    let body: T & GoogleErrorResponse;
    try {
      body = (await response.json()) as T & GoogleErrorResponse;
    } catch {
      throw new MapsApiError('api_error', 'Google Maps returned an invalid response.');
    }

    if (!response.ok) {
      throw new MapsApiError(
        'api_error',
        body.error?.message ??
          'Google Places API is blocked. Enable Places API (New), billing, and this key permission.',
      );
    }
    return body;
  }

  private async requestGeocode(params: Record<string, string>): Promise<GeocodeResponse> {
    const searchParams = new URLSearchParams({ ...params, key: env.googlePlacesApiKey });
    let response: Response;
    try {
      response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${searchParams}`);
    } catch {
      throw new MapsApiError('network', 'Could not reach Google Maps. Check your connection.');
    }
    const body = (await response.json()) as GeocodeResponse;
    if (!response.ok || !['OK', 'ZERO_RESULTS'].includes(body.status ?? '')) {
      throw new MapsApiError('api_error', body.error_message ?? 'Google Maps geocoding failed.');
    }
    return body;
  }

  async autocomplete(query: string, sessionToken?: string): Promise<PlacePrediction[]> {
    const response = await this.request<AutocompleteResponse>(
      '/places:autocomplete',
      {
        method: 'POST',
        body: JSON.stringify({
          input: query,
          ...(sessionToken ? { sessionToken } : {}),
        }),
      },
      'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat',
    );
    return (response.suggestions ?? [])
      .map((suggestion) => suggestion.placePrediction)
      .filter((prediction): prediction is GooglePrediction => Boolean(prediction))
      .map((prediction) => ({
        placeId: prediction.placeId,
        primaryText: prediction.structuredFormat?.mainText?.text ?? prediction.text?.text ?? '',
        secondaryText: prediction.structuredFormat?.secondaryText?.text ?? '',
        description: prediction.text?.text ?? '',
      }));
  }

  async getPlaceDetails(placeId: string, _sessionToken?: string): Promise<PlaceDetails | null> {
    const response = await this.request<GooglePlace>(
      `/places/${encodeURIComponent(placeId)}`,
      undefined,
      'id,displayName,formattedAddress,location',
    );
    const place = response;
    const location = place?.location;
    if (!place || !location) return null;
    return {
      placeId: place.id,
      name: place.displayName?.text ?? place.formattedAddress ?? 'Selected place',
      formattedAddress: place.formattedAddress ?? place.displayName?.text ?? 'Selected place',
      location,
    };
  }

  async geocode(address: string): Promise<LatLng | null> {
    const response = await this.requestGeocode({ address });
    const location = response.results?.[0]?.geometry?.location;
    return location ? { latitude: location.lat, longitude: location.lng } : null;
  }

  async reverseGeocode(latitude: number, longitude: number): Promise<SelectedLocation> {
    const response = await this.requestGeocode({
      latlng: `${latitude},${longitude}`,
    });
    const result = response.results?.[0];
    return {
      placeId: result?.place_id ?? `google-${latitude}-${longitude}`,
      label: result?.formatted_address ?? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
      latitude,
      longitude,
      source: 'geocode',
    };
  }

  async resolveLocation(label: string, placeId?: string): Promise<SelectedLocation> {
    const details = placeId ? await this.getPlaceDetails(placeId) : null;
    const location = details?.location ?? (await this.geocode(label));
    if (!location) throw new MapsApiError('zero_results', 'Google Maps could not find that place.');
    return {
      placeId: details?.placeId ?? `google-${location.latitude}-${location.longitude}`,
      label: details?.formattedAddress ?? label,
      latitude: location.latitude,
      longitude: location.longitude,
      source: details ? 'places' : 'geocode',
    };
  }

  async estimateRouteDistance(
    start: SelectedLocation,
    end: SelectedLocation,
  ): Promise<RouteEstimate> {
    const distanceMeters = haversineMeters(start, end);
    return {
      distanceMeters,
      distanceLabel: `${(distanceMeters / 1000).toFixed(1)} km`,
      durationSeconds: null,
      durationLabel: null,
      method: 'haversine',
    };
  }

  getStaticMapPreviewUrl(
    start: SelectedLocation,
    end: SelectedLocation,
    options: MapPreviewOptions = {},
  ): string {
    const width = options.width ?? 600;
    const height = options.height ?? 300;
    const center = `${(start.latitude + end.latitude) / 2},${(start.longitude + end.longitude) / 2}`;
    return `https://maps.googleapis.com/maps/api/staticmap?center=${center}&zoom=11&size=${width}x${height}&markers=color:green|${start.latitude},${start.longitude}&markers=color:red|${end.latitude},${end.longitude}&key=${env.googleMapsApiKey}`;
  }
}
