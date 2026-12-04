import { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

import {
  attachResilientMapHandlers,
  azureHeaders,
  azureRasterStyle,
  azureSearchUrl,
  readAzureMapConfig,
} from '../lib/azure-maps';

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

const START = { latitude: 32.77, longitude: 74.84 };
const azureMaps = readAzureMapConfig();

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
  if (status === 401 || status === 403 || /invalid subscription|not authorized|not authenticated/i.test(message)) {
    return 'Map access was denied. Check the map configuration on the API.';
  }

  if (/cors|failed to fetch|networkerror/i.test(message)) {
    return 'The browser could not reach the map service.';
  }

  return 'Maps failed to load. Check that the API is running and maps are configured there.';
}

function createPin(): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'hub-location-marker';
  element.setAttribute('aria-label', 'Selected location');
  return element;
}

type AzureSearchResult = {
  poi?: { name?: string };
  address?: { freeformAddress?: string };
  position?: { lat?: number; lon?: number };
};

type SearchPayload = {
  results?: AzureSearchResult[];
  addresses?: Array<{ address?: { freeformAddress?: string } }>;
};

type PhotonFeature = {
  geometry?: { coordinates?: number[] };
  properties?: {
    name?: string;
    housenumber?: string;
    street?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    district?: string;
    state?: string;
    country?: string;
  };
};

function photonFeatureToResult(feature: PhotonFeature): AzureSearchResult | null {
  const pair = feature.geometry?.coordinates;
  if (!Array.isArray(pair) || pair.length < 2) return null;
  const longitude = Number(pair[0]);
  const latitude = Number(pair[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const props = feature.properties || {};
  const name = String(props.name || '').trim();
  const street = [props.housenumber, props.street].filter(Boolean).join(' ').trim();
  const locality = props.city || props.town || props.village || props.county || props.district || '';
  const freeformAddress = [street, locality, props.state, props.country].filter(Boolean).join(', ') || name || 'Selected location';
  return {
    ...(name ? { poi: { name } } : {}),
    address: { freeformAddress },
    position: { lat: latitude, lon: longitude },
  };
}

async function photonFallback(path: string, params: Record<string, string>): Promise<SearchPayload> {
  if (path === '/search/fuzzy/json') {
    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('q', params.query || '');
    url.searchParams.set('limit', params.limit || '5');
    url.searchParams.set('lang', 'en');
    url.searchParams.set('bbox', '68.1,6.5,97.4,37.2');
    if (params.lat && params.lon) {
      url.searchParams.set('lat', params.lat);
      url.searchParams.set('lon', params.lon);
    }
    const response = await fetch(url.toString(), { headers: azureHeaders() });
    if (!response.ok) throw new Error(`Map search failed (${response.status}).`);
    const payload = (await response.json()) as { features?: PhotonFeature[] };
    return { results: (payload.features ?? []).map(photonFeatureToResult).filter((item): item is AzureSearchResult => Boolean(item)) };
  }

  const [latText = '', lonText = ''] = String(params.query || '').split(',');
  const url = new URL('https://photon.komoot.io/reverse');
  url.searchParams.set('lat', latText.trim());
  url.searchParams.set('lon', lonText.trim());
  url.searchParams.set('lang', 'en');
  const response = await fetch(url.toString(), { headers: azureHeaders() });
  if (!response.ok) throw new Error(`Map reverse search failed (${response.status}).`);
  const payload = (await response.json()) as { features?: PhotonFeature[] };
  const first = payload.features?.[0] ? photonFeatureToResult(payload.features[0]) : null;
  return {
    addresses: [{ address: { freeformAddress: first?.address?.freeformAddress || 'Selected location' } }],
  };
}

async function azureSearch(path: string, params: Record<string, string>): Promise<SearchPayload> {
  if (azureMaps.configured) {
    try {
      const response = await fetch(azureSearchUrl(azureMaps, path, params), {
        headers: azureHeaders(),
      });
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (response.ok && contentType.includes('application/json')) {
        return (await response.json()) as SearchPayload;
      }
    } catch {
      // Fall back to direct Photon search when API proxy is unavailable.
    }
  }
  return photonFallback(path, params);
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
    setSearching(true);
    setMapError(null);
    try {
      const data = await azureSearch('/search/fuzzy/json', {
        query,
        typeahead: 'true',
        limit: '5',
        language: 'en-US',
        lat: String(center?.latitude ?? START.latitude),
        lon: String(center?.longitude ?? START.longitude),
      });
      const places = (data.results ?? []).flatMap((result) => {
        const latitude = result.position?.lat;
        const longitude = result.position?.lon;
        if (typeof latitude !== 'number' || typeof longitude !== 'number') return [];
        const name = result.poi?.name?.trim();
        const address = result.address?.freeformAddress?.trim();
        return [
          {
            latitude,
            longitude,
            label: name && address && !address.toLowerCase().startsWith(name.toLowerCase())
              ? `${name}, ${address}`
              : address || name || 'Selected location',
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
    try {
      const data = await azureSearch('/search/address/reverse/json', {
        query: `${latitude},${longitude}`,
        language: 'en-US',
      });
      const result = data.addresses?.[0];
      return {
        latitude,
        longitude,
        label: result?.address?.freeformAddress || 'Selected location',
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

    let map: MapLibreMap | null = null;
    let detachHandlers: (() => void) | undefined;
    let resizeTimer: number | undefined;

    try {
      map = new MapLibreMap({
        container: node,
        style: azureRasterStyle(azureMaps),
        center: [START.longitude, START.latitude],
        zoom: 12,
      });
      mapRef.current = map;
      map.addControl(new NavigationControl(), 'top-right');

      detachHandlers = attachResilientMapHandlers(map, azureMaps, {
        unavailableMessage: 'Maps failed to load.',
        onClear: () => setMapError(null),
        onError: (_message, error) => setMapError(mapLoadErrorMessage(error)),
      });

      map.on('click', (event) => {
        const { lat: latitude, lng: longitude } = event.lngLat;
        showPin({ latitude, longitude });
        void reverseGeocode(latitude, longitude).then((next) => choose(next));
      });
      resizeTimer = window.setTimeout(() => map?.resize(), 150);
    } catch (error) {
      setMapError(mapLoadErrorMessage(error));
    }

    return () => {
      if (resizeTimer !== undefined) {
        window.clearTimeout(resizeTimer);
      }
      detachHandlers?.();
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
