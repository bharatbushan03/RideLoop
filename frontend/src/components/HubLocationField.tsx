import { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(workerUrl);

export type MapPoint = {
  latitude: number;
  longitude: number;
  label?: string;
};

type HubLocationFieldProps = {
  hub: string;
  onHubChange: (value: string) => void;
  point: MapPoint | null;
  onPointChange: (point: MapPoint | null) => void;
};

const START = { latitude: 32.7266, longitude: 74.857 };
const awsRegion = String(import.meta.env.VITE_AWS_LOCATION_REGION || '').trim();
const configuredMapStyle = String(import.meta.env.VITE_AWS_MAP_STYLE_ID || '').trim();
const awsMapStyle = configuredMapStyle && !configuredMapStyle.startsWith('your-') ? configuredMapStyle : 'Standard';
const awsApiKey = String(import.meta.env.VITE_AWS_LOCATION_API_KEY || '').trim();
const awsConfigured = Boolean(
  awsRegion &&
    !awsRegion.startsWith('your-') &&
    awsApiKey &&
    !awsApiKey.startsWith('your-'),
);

type AwsMapStyle = {
  sources?: Record<string, { tiles?: string[] }>;
};

type AwsMapAccessError = Error & {
  status?: number;
  resource?: 'style' | 'tile';
};

function awsMapStyleUrl(): string {
  return `https://maps.geo.${awsRegion}.amazonaws.com/v2/styles/${encodeURIComponent(awsMapStyle)}/descriptor?key=${encodeURIComponent(awsApiKey)}`;
}

function createAwsMapAccessError(status: number, resource: 'style' | 'tile'): AwsMapAccessError {
  const error = new Error(`AWS map ${resource} request failed (${status}).`) as AwsMapAccessError;
  error.status = status;
  error.resource = resource;
  return error;
}

async function verifyAwsMapAccess(): Promise<void> {
  const styleResponse = await fetch(awsMapStyleUrl());
  if (!styleResponse.ok) {
    throw createAwsMapAccessError(styleResponse.status, 'style');
  }

  const style = (await styleResponse.json()) as AwsMapStyle;
  const tileTemplate = Object.values(style.sources ?? {}).find((source) => source.tiles?.[0])?.tiles?.[0];
  if (!tileTemplate) {
    return;
  }

  const tileUrl = tileTemplate.replace('{z}', '0').replace('{x}', '0').replace('{y}', '0');
  const tileResponse = await fetch(tileUrl);
  if (!tileResponse.ok) {
    throw createAwsMapAccessError(tileResponse.status, 'tile');
  }
}

function mapErrorDetails(error: unknown): { status?: number; message: string } {
  if (error instanceof Error) {
    const status = 'status' in error && typeof error.status === 'number' ? error.status : undefined;
    return { status, message: error.message };
  }

  if (typeof error === 'object' && error !== null) {
    const candidate = error as { status?: unknown; message?: unknown };
    return {
      status: typeof candidate.status === 'number' ? candidate.status : undefined,
      message: typeof candidate.message === 'string' ? candidate.message : String(error),
    };
  }

  return { message: String(error ?? '') };
}

function mapLoadErrorMessage(error: unknown): string {
  const { status, message } = mapErrorDetails(error);
  if (status === 401 || status === 403 || /not authorized|not authenticated|explicit deny/i.test(message)) {
    return `AWS map access is denied. Allow geo:GetMap* and geo-maps:GetTile for ${awsRegion}, then restart the admin app.`;
  }

  if (/cors|failed to fetch|networkerror/i.test(message)) {
    return 'The browser could not reach AWS map tiles. Check the API key restrictions and allowed web referrer.';
  }

  return 'AWS map failed to load. Check the AWS API key and map style access.';
}

function createPin(): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'hub-location-marker';
  element.setAttribute('aria-label', 'Selected location');
  return element;
}

type AwsPlaceResult = {
  PlaceId?: string;
  Title?: string;
  Place?: { Label?: string; Position?: [number, number] };
  Position?: [number, number];
};

async function awsPlaces(path: string, body: Record<string, unknown>) {
  const response = await fetch(
    `https://places.geo.${awsRegion}.amazonaws.com${path}?key=${encodeURIComponent(awsApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) {
    const detail = await response.text();
    let message = `AWS Location search failed (${response.status}).`;
    try {
      const body = JSON.parse(detail) as { message?: unknown; Message?: unknown };
      const awsMessage = body.message || body.Message;
      if (typeof awsMessage === 'string' && awsMessage.trim()) {
        message = `AWS Location search failed (${response.status}): ${awsMessage}`;
      }
    } catch {
      // Keep the status-only message when AWS does not return JSON.
    }
    throw new Error(message);
  }
  return (await response.json()) as { ResultItems?: AwsPlaceResult[] };
}

export function HubLocationField({ hub, onHubChange, point, onPointChange }: HubLocationFieldProps) {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MapPoint[]>([]);
  const [searching, setSearching] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  async function searchPlaces(query: string, center?: { latitude: number; longitude: number }) {
    if (!awsConfigured) {
      setMapError('AWS Location map is not configured. Set the region and API key.');
      return;
    }
    setSearching(true);
    setMapError(null);
    try {
      const data = await awsPlaces('/v2/suggest', {
        QueryText: query,
        MaxResults: 5,
        AdditionalFeatures: ['Core'],
        BiasPosition: [center?.longitude ?? START.longitude, center?.latitude ?? START.latitude],
      });
      const places = (data.ResultItems ?? []).flatMap((result) => {
        const [longitude, latitude] = result.Position ?? result.Place?.Position ?? [];
        if (typeof latitude !== 'number' || typeof longitude !== 'number') return [];
        return [
          {
            latitude,
            longitude,
            label: result.Title || result.Place?.Label || 'Selected location',
          },
        ];
      });
      setResults(places);
      if (places.length === 0) setMapError('No matching places.');
    } catch (err) {
      setResults([]);
      setMapError(err instanceof Error ? err.message : 'Map search failed.');
    } finally {
      setSearching(false);
    }
  }

  async function reverseGeocode(latitude: number, longitude: number) {
    if (!awsConfigured) return { latitude, longitude, label: 'Selected location' };
    try {
      const data = await awsPlaces('/v2/reverse-geocode', {
        QueryPosition: [longitude, latitude],
        MaxResults: 1,
      });
      const result = data.ResultItems?.[0];
      return {
        latitude,
        longitude,
        label: result?.Title || result?.Place?.Label || 'Selected location',
      };
    } catch {
      return { latitude, longitude, label: 'Selected location' };
    }
  }

  function showPin(next: MapPoint) {
    const map = mapRef.current;
    if (!map) return;
    const coordinates: [number, number] = [next.longitude, next.latitude];
    if (markerRef.current) markerRef.current.setLngLat(coordinates);
    else markerRef.current = new Marker({ element: createPin() }).setLngLat(coordinates).addTo(map);
    map.easeTo({ center: coordinates, zoom: Math.max(map.getZoom(), 16) });
  }

  function choose(next: MapPoint) {
    showPin(next);
    onPointChange(next);
    if (next.label) onHubChange(next.label);
    setResults([]);
    setMapError(null);
  }

  useEffect(() => {
    const node = mapNode.current;
    if (!node) return undefined;

    if (!awsConfigured) {
      setMapError('AWS Location map is not configured. Set the region and API key.');
      return undefined;
    }

    let disposed = false;
    let map: MapLibreMap | null = null;
    let resizeTimer: number | undefined;

    void verifyAwsMapAccess()
      .then(() => {
        if (disposed) return;

        map = new MapLibreMap({
          container: node,
          style: awsMapStyleUrl(),
          center: [START.longitude, START.latitude],
          zoom: 12,
        });
        mapRef.current = map;
        map.addControl(new NavigationControl(), 'top-right');
        map.on('load', () => setMapError(null));
        map.on('error', (event) => {
          setMapError(mapLoadErrorMessage(event.error));
        });

        map.on('click', (event) => {
          const { lat: latitude, lng: longitude } = event.lngLat;
          showPin({ latitude, longitude });
          void reverseGeocode(latitude, longitude).then((next) => choose(next));
        });
        resizeTimer = window.setTimeout(() => map?.resize(), 150);
      })
      .catch((error) => {
        if (!disposed) {
          setMapError(mapLoadErrorMessage(error));
        }
      });

    return () => {
      disposed = true;
      if (resizeTimer !== undefined) {
        window.clearTimeout(resizeTimer);
      }
      markerRef.current?.remove();
      markerRef.current = null;
      map?.remove();
      mapRef.current = null;
    };
    // The map is created once for this dialog. Parent setters are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function search() {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    setMapError(null);
    try {
      const center = mapRef.current?.getCenter();
      await searchPlaces(
        trimmed,
        center ? { latitude: center.lat, longitude: center.lng } : undefined,
      );
    } catch (err) {
      setResults([]);
      setMapError(err instanceof Error ? err.message : 'Map search failed.');
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <input
          className="inp"
          placeholder="Search the map"
          value={query}
          aria-label="Search the map"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void search();
            }
          }}
        />
        <button type="button" className="btn shrink-0" onClick={() => void search()} disabled={searching}>
          {searching ? 'Searching…' : 'Search'}
        </button>
      </div>
      {results.length > 0 ? (
        <ul className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          {results.map((result) => (
            <li key={`${result.latitude}:${result.longitude}:${result.label}`}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                onClick={() => choose(result)}
              >
                {result.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div
        ref={mapNode}
        className="h-80 w-full overflow-hidden rounded-lg border border-slate-300"
        role="application"
        aria-label="Map. Click to choose the organization location."
      />
      <input
        className="inp"
        name="transport_hub"
        required
        placeholder="Campus or hub"
        value={hub}
        onChange={(event) => onHubChange(event.target.value)}
      />
      <p className="text-xs text-slate-500">
        {point
          ? 'Location selected. You can click the map again to move it.'
          : 'Search or click the map to place the campus or hub. You do not enter coordinates.'}
      </p>
      {mapError ? <p className="text-xs text-red-700">{mapError}</p> : null}
    </div>
  );
}
