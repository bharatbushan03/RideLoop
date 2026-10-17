import type { LatLng, PlaceDetails, PlacePrediction } from '@/types';
import type { MapPreviewOptions, RouteEstimate, SelectedLocation } from '@/types/location';

export type MapsProviderKind = 'google' | 'osm' | 'mock' | 'none';

export type MapsService = {
  readonly providerKind: MapsProviderKind;
  readonly isMock: boolean;

  isConfigured(): boolean;

  autocomplete(query: string, sessionToken?: string): Promise<PlacePrediction[]>;
  getPlaceDetails(placeId: string, sessionToken?: string): Promise<PlaceDetails | null>;
  geocode(address: string): Promise<LatLng | null>;

  reverseGeocode(latitude: number, longitude: number): Promise<SelectedLocation>;

  /** Resolve a user selection to validated coordinates. */
  resolveLocation(label: string, placeId?: string): Promise<SelectedLocation>;

  /** A → B route distance (no multi-stop). */
  estimateRouteDistance(start: SelectedLocation, end: SelectedLocation): Promise<RouteEstimate>;

  /** Static map preview URL — null when unavailable (e.g. mock provider). */
  getStaticMapPreviewUrl(
    start: SelectedLocation,
    end: SelectedLocation,
    options?: MapPreviewOptions,
  ): string | null;
};
