import { env } from '@/lib/env';
import { MapsApiError } from '@/services/maps/errors';
import type { MapsService } from '@/services/maps/types';
import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { RouteEstimate, SelectedLocation } from '@/types/location';
import { formatDistance, formatDuration, haversineRouteEstimate } from '@/utils/route';

type AwsPlace = {
  Id?: string;
  PlaceId?: string;
  Title?: string;
  Position?: number[];
  SuggestResultItemType?: string;
  Address?: { Label?: string };
  Place?: {
    PlaceId?: string;
    Title?: string;
    Position?: number[];
    Label?: string;
    Address?: { Label?: string };
  };
};

type AwsPlacesResponse = { ResultItems?: AwsPlace[] };

type AwsRouteSummary = {
  Distance?: number;
  Duration?: number;
};

/** AWS Routes V2 reports distance in meters and duration in seconds. */
export function awsRouteSummaryToEstimate(summary?: AwsRouteSummary): RouteEstimate | null {
  if (!summary || typeof summary.Distance !== 'number' || summary.Distance <= 0) {
    return null;
  }

  const durationSeconds =
    typeof summary.Duration === 'number' && summary.Duration >= 0
      ? Math.round(summary.Duration)
      : null;

  return {
    distanceMeters: summary.Distance,
    distanceLabel: formatDistance(summary.Distance),
    durationSeconds,
    durationLabel: durationSeconds === null ? null : formatDuration(durationSeconds),
    method: 'directions',
  };
}

function toLatLng(position?: number[]): LatLng | null {
  if (
    !position ||
    position.length < 2 ||
    typeof position[0] !== 'number' ||
    typeof position[1] !== 'number'
  ) {
    return null;
  }

  return { longitude: position[0], latitude: position[1] };
}

function placeLabel(place: AwsPlace): string {
  return place.Title || place.Address?.Label || place.Place?.Address?.Label || 'Selected location';
}

export class AWSMapsProvider implements MapsService {
  readonly providerKind = 'aws' as const;
  readonly isMock = false;
  private readonly apiKey = env.awsLocationApiKey;
  private readonly region = env.awsLocationRegion;

  isConfigured(): boolean {
    return !!this.apiKey && !this.apiKey.startsWith('your-') && !!this.region;
  }

  private url(service: 'places' | 'routes', path: string): string {
    return `https://${service}.geo.${this.region}.amazonaws.com${path}?key=${encodeURIComponent(this.apiKey)}`;
  }

  private async awsFetch(
    service: 'places' | 'routes',
    path: string,
    body?: unknown,
  ): Promise<Response> {
    return fetch(this.url(service, path), {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  async autocomplete(query: string): Promise<PlacePrediction[]> {
    if (!this.isConfigured()) {
      return [];
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }

    try {
      const response = await this.awsFetch('places', '/v2/suggest', {
        QueryText: trimmed,
        MaxResults: 5,
        AdditionalFeatures: ['Core'],
        BiasPosition: [74.857, 32.7266],
        Filter: { IncludeCountries: ['IND'] },
      });
      if (!response.ok) {
        throw new MapsApiError('api_error', `AWS autocomplete failed: ${response.status}`);
      }

      const data = (await response.json()) as AwsPlacesResponse;
      return (data.ResultItems ?? []).flatMap((place) => {
        const placeId = place.PlaceId || place.Id || place.Place?.PlaceId;
        if (!placeId || place.SuggestResultItemType === 'Query') {
          return [];
        }

        const description = placeLabel(place);
        return [
          {
            placeId: `aws:${placeId}`,
            primaryText: place.Title || place.Place?.Title || description,
            secondaryText: place.Address?.Label || place.Place?.Address?.Label || '',
            description,
          },
        ];
      });
    } catch (error) {
      if (error instanceof MapsApiError) throw error;
      throw new MapsApiError('api_error', 'AWS Place autocomplete failed');
    }
  }

  async getPlaceDetails(placeId: string): Promise<PlaceDetails | null> {
    if (!this.isConfigured()) {
      return null;
    }

    const match = placeId.match(/^aws:(.+)$/);
    if (!match) {
      return null;
    }

    const awsPlaceId = match[1];
    if (!awsPlaceId) {
      return null;
    }

    try {
      const response = await this.awsFetch(
        'places',
        `/v2/place/${encodeURIComponent(awsPlaceId)}`,
      );
      if (!response.ok) {
        throw new MapsApiError('api_error', `AWS place details failed: ${response.status}`);
      }

      const place = (await response.json()) as AwsPlace;
      const location = toLatLng(place.Position);
      if (!location) {
        return null;
      }

      const formattedAddress = placeLabel(place);
      return {
        placeId,
        name: place.Title || formattedAddress,
        formattedAddress,
        location,
      };
    } catch (error) {
      if (error instanceof MapsApiError) throw error;
      throw new MapsApiError('api_error', 'AWS place details failed');
    }
  }

  async geocode(address: string): Promise<LatLng | null> {
    if (!this.isConfigured()) {
      return null;
    }

    try {
      const response = await this.awsFetch('places', '/v2/geocode', {
        QueryText: address,
        MaxResults: 1,
        Filter: { IncludeCountries: ['IND'] },
      });
      if (!response.ok) {
        throw new MapsApiError('api_error', `AWS geocode failed: ${response.status}`);
      }

      const data = (await response.json()) as AwsPlacesResponse;
      return toLatLng(data.ResultItems?.[0]?.Position);
    } catch (error) {
      if (error instanceof MapsApiError) throw error;
      throw new MapsApiError('api_error', 'AWS geocode failed');
    }
  }

  async reverseGeocode(latitude: number, longitude: number): Promise<SelectedLocation> {
    if (!this.isConfigured()) {
      throw new MapsApiError('not_configured', 'AWS Location Service not configured');
    }

    try {
      const response = await this.awsFetch('places', '/v2/reverse-geocode', {
        QueryPosition: [longitude, latitude],
        MaxResults: 1,
      });
      if (!response.ok) {
        throw new MapsApiError('api_error', `AWS reverse geocode failed: ${response.status}`);
      }

      const data = (await response.json()) as AwsPlacesResponse;
      const place = data.ResultItems?.[0];
      if (!place) {
        throw new MapsApiError('zero_results', 'Could not identify that map location.');
      }

      const location = toLatLng(place.Position);
      return {
        placeId: `aws:${place.PlaceId || `${latitude},${longitude}`}`,
        label: placeLabel(place),
        latitude: location?.latitude ?? latitude,
        longitude: location?.longitude ?? longitude,
        source: 'aws',
      };
    } catch (error) {
      if (error instanceof MapsApiError) throw error;
      throw new MapsApiError('api_error', 'AWS reverse geocode failed');
    }
  }

  async resolveLocation(label: string, placeId?: string): Promise<SelectedLocation> {
    const trimmed = label.trim();
    if (!trimmed) {
      throw new MapsApiError('invalid_coordinates', 'Enter a location.');
    }

    if (placeId?.startsWith('aws:')) {
      const details = await this.getPlaceDetails(placeId);
      if (details) {
        return {
          placeId,
          label: details.formattedAddress,
          ...details.location,
          source: 'aws',
        };
      }
    }

    const location = await this.geocode(trimmed);
    if (!location) {
      throw new MapsApiError('zero_results', 'Could not resolve this location with AWS Location Service.');
    }

    return {
      placeId: placeId || `aws:${trimmed.replace(/\s+/g, '-').slice(0, 48)}`,
      label: trimmed,
      ...location,
      source: 'aws',
    };
  }

  async estimateRouteDistance(start: SelectedLocation, end: SelectedLocation): Promise<RouteEstimate> {
    if (!this.isConfigured()) {
      return haversineRouteEstimate(start, end);
    }

    try {
      const response = await this.awsFetch('routes', '/v2/routes', {
        Origin: [start.longitude, start.latitude],
        Destination: [end.longitude, end.latitude],
        TravelMode: 'Car',
      });
      if (!response.ok) {
        throw new MapsApiError('api_error', `AWS routing failed: ${response.status}`);
      }

      const data = (await response.json()) as { Routes?: { Summary?: AwsRouteSummary }[] };
      const estimate = awsRouteSummaryToEstimate(data.Routes?.[0]?.Summary);
      if (estimate) return estimate;
    } catch {
      // Routing failed, fall back to a straight-line estimate.
    }

    return haversineRouteEstimate(start, end);
  }
}
