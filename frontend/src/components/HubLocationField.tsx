import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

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

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    street?: string;
    city?: string;
    state?: string;
    country?: string;
  };
};

const START = { latitude: 32.7266, longitude: 74.857 };

const pin = L.divIcon({
  className: '',
  html: '<span style="display:block;width:18px;height:18px;border-radius:999px;background:#0f766e;border:2px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,.45)"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function featureLabel(feature: PhotonFeature): string {
  const properties = feature.properties ?? {};
  const parts = [properties.name, properties.street, properties.city, properties.state, properties.country]
    .map((part) => part?.trim())
    .filter((part, index, all): part is string => Boolean(part) && all.indexOf(part) === index);
  return parts.join(', ') || 'Selected location';
}

function toPoint(feature: PhotonFeature): MapPoint | null {
  const [longitude, latitude] = feature.geometry?.coordinates ?? [];
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
  return { latitude, longitude, label: featureLabel(feature) };
}

async function photon(path: string, params: Record<string, string>): Promise<PhotonFeature[]> {
  const search = new URLSearchParams({ lang: 'en', ...params });
  const response = await fetch(`https://photon.komoot.io${path}?${search.toString()}`);
  if (!response.ok) throw new Error('Map search failed.');
  const data = (await response.json()) as { features?: PhotonFeature[] };
  return data.features ?? [];
}

export function HubLocationField({ hub, onHubChange, point, onPointChange }: HubLocationFieldProps) {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MapPoint[]>([]);
  const [searching, setSearching] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  function showPin(next: MapPoint) {
    const map = mapRef.current;
    if (!map) return;
    const latLng = L.latLng(next.latitude, next.longitude);
    if (markerRef.current) markerRef.current.setLatLng(latLng);
    else markerRef.current = L.marker(latLng, { icon: pin }).addTo(map);
    map.setView(latLng, Math.max(map.getZoom(), 16));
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
    if (!node || mapRef.current) return undefined;

    const map = L.map(node, { scrollWheelZoom: true }).setView([START.latitude, START.longitude], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);
    map.on('click', (event) => {
      const latitude = event.latlng.lat;
      const longitude = event.latlng.lng;
      showPin({ latitude, longitude });
      void photon('/reverse', { lat: String(latitude), lon: String(longitude) })
        .then((features) => {
          const next = features[0] ? toPoint(features[0]) : null;
          choose(
            next
              ? { latitude, longitude, label: next.label }
              : { latitude, longitude, label: 'Selected location' },
          );
        })
        .catch(() => {
          choose({ latitude, longitude, label: 'Selected location' });
        });
    });
    mapRef.current = map;
    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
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
      const features = await photon('/api/', {
        q: trimmed,
        limit: '5',
        ...(center ? { lat: String(center.lat), lon: String(center.lng) } : {}),
      });
      const places = features.flatMap((feature) => {
        const next = toPoint(feature);
        return next ? [next] : [];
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
