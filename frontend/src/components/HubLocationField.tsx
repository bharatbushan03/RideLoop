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
const awsMapStyle = String(import.meta.env.VITE_AWS_MAP_STYLE_ID || 'Standard').trim() || 'Standard';
const awsPlaceIndexName = String(
  import.meta.env.VITE_AWS_LOCATION_PLACE_INDEX_NAME || '',
).trim();
const awsApiKey = String(import.meta.env.VITE_AWS_LOCATION_API_KEY || '').trim();
const awsConfigured = Boolean(awsRegion && awsApiKey);

function createPin(): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'hub-location-marker';
  element.setAttribute('aria-label', 'Selected location');
  return element;
}

type AwsPlaceResult = {
  PlaceId?: string;
  Title?: string;
  Place?: { Label?: string };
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
  if (!response.ok) throw new Error(`AWS Location search failed (${response.status}).`);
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
      setMapError('AWS Location map is not configured. Set the region, map name, and API key.');
      return;
    }
    setSearching(true);
    setMapError(null);
    try {
      const data = await awsPlaces('/v2/suggest', {
        QueryText: query,
        MaxResults: 5,
        ...(awsPlaceIndexName ? { Filter: { IncludeCountries: ['IND'] } } : {}),
        ...(center ? { BiasPosition: [center.longitude, center.latitude] } : {}),
      });
      const places = (data.ResultItems ?? []).flatMap((result) => {
        const [longitude, latitude] = result.Position ?? [];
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

    const styleUrl = `https://maps.geo.${awsRegion}.amazonaws.com/v2/styles/${encodeURIComponent(awsMapStyle)}/descriptor?key=${encodeURIComponent(awsApiKey)}`;
    const map = new MapLibreMap({
      container: node,
      style: styleUrl,
      center: [START.longitude, START.latitude],
      zoom: 12,
    });
    mapRef.current = map;
    map.addControl(new NavigationControl(), 'top-right');
    map.on('load', () => setMapError(null));
    map.on('error', () => {
      setMapError('AWS map failed to load. Check the AWS API key and map style access.');
    });

    map.on('click', (event) => {
      const { lat: latitude, lng: longitude } = event.lngLat;
      showPin({ latitude, longitude });
      void reverseGeocode(latitude, longitude).then((next) => choose(next));
    });
    const timer = window.setTimeout(() => map.resize(), 150);
    return () => {
      window.clearTimeout(timer);
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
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
