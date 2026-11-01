import { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

import {
  azureHeaders,
  azureRasterStyle,
  azureSearchUrl,
  azureTileTemplate,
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

const START = { latitude: 32.7266, longitude: 74.857 };
const azureMaps = readAzureMapConfig();

type AzureMapAccessError = Error & {
  status?: number;
};

function createAzureMapAccessError(status: number): AzureMapAccessError {
  const error = new Error(`Azure Maps tile request failed (${status}).`) as AzureMapAccessError;
  error.status = status;
  return error;
}

async function verifyAzureMapAccess(): Promise<void> {
  const tileResponse = await fetch(azureTileTemplate(azureMaps, '0', '0', '0'));
  if (!tileResponse.ok) {
    throw createAzureMapAccessError(tileResponse.status);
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
  if (status === 401 || status === 403 || /invalid subscription|not authorized|not authenticated/i.test(message)) {
    return 'Azure Maps access is denied. Check the subscription key, then restart the admin app.';
  }

  if (/cors|failed to fetch|networkerror/i.test(message)) {
    return 'The browser could not reach Azure Maps. Allow this admin origin on the Azure Maps account CORS settings.';
  }

  return 'Azure Maps failed to load. Check the subscription key and map style.';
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

async function azureSearch(path: string, params: Record<string, string>) {
  const response = await fetch(azureSearchUrl(azureMaps, path, params), {
    headers: azureHeaders(azureMaps),
  });
  if (!response.ok) {
    const detail = await response.text();
    let message = `Azure Maps search failed (${response.status}).`;
    try {
      const body = JSON.parse(detail) as { error?: { message?: unknown }; message?: unknown };
      const azureMessage = body.error?.message || body.message;
      if (typeof azureMessage === 'string' && azureMessage.trim()) {
        message = `Azure Maps search failed (${response.status}): ${azureMessage}`;
      }
    } catch {
      // Keep the status-only message when Azure Maps does not return JSON.
    }
    throw new Error(message);
  }
  return (await response.json()) as { results?: AzureSearchResult[]; addresses?: Array<{ address?: { freeformAddress?: string } }> };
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
    if (!azureMaps.configured) {
      setMapError('Azure Maps is not configured. Set the subscription key.');
      return;
    }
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
    if (!azureMaps.configured) return { latitude, longitude, label: 'Selected location' };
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

    if (!azureMaps.configured) {
      setMapError('Azure Maps is not configured. Set the subscription key.');
      return undefined;
    }

    let disposed = false;
    let map: MapLibreMap | null = null;
    let resizeTimer: number | undefined;

    void verifyAzureMapAccess()
      .then(() => {
        if (disposed) return;

        map = new MapLibreMap({
          container: node,
          style: azureRasterStyle(azureMaps),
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
