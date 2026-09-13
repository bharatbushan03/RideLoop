/** A location confirmed by the maps provider — never from raw user-typed coordinates. */
export type SelectedLocation = {
  placeId: string;
  label: string;
  latitude: number;
  longitude: number;
  /** How the coordinates were resolved */
  source: 'places' | 'geocode' | 'osm' | 'mock';
};

export type RouteEstimate = {
  distanceMeters: number;
  distanceLabel: string;
  durationSeconds: number | null;
  durationLabel: string | null;
  /** straight-line fallback when Directions API unavailable */
  method: 'directions' | 'haversine';
};

export type MapPreviewOptions = {
  width?: number;
  height?: number;
};
