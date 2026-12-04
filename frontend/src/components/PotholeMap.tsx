import { useEffect, useRef, useState } from 'react';
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

import {
  attachResilientMapHandlers,
  azureRasterStyle,
  readAzureMapConfig,
} from '../lib/azure-maps';

setWorkerUrl(workerUrl);

type PotholeMapLocation = {
  id: string;
  location: string;
  severity: string;
  driver: string;
  latitude: number;
  longitude: number;
};

const JAMMU_CENTER: [number, number] = [74.84, 32.77];
const mapConfig = readAzureMapConfig();

function markerElement(location: PotholeMapLocation): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'pothole-map-marker';
  element.textContent = '!';
  element.title = location.location;
  element.setAttribute('aria-label', location.location);
  Object.assign(element.style, {
    alignItems: 'center',
    background: '#dc2626',
    border: '2px solid white',
    borderRadius: '50%',
    boxShadow: '0 1px 5px rgba(15, 23, 42, .35)',
    color: 'white',
    display: 'flex',
    fontSize: '13px',
    fontWeight: '700',
    height: '24px',
    justifyContent: 'center',
    width: '24px',
  });
  return element;
}

function showLocations(map: MapLibreMap, locations: PotholeMapLocation[], duration: number) {
  if (!locations.length) {
    map.easeTo({ center: JAMMU_CENTER, zoom: 10.5, duration });
    return;
  }
  if (locations.length === 1) {
    const [location] = locations;
    map.easeTo({
      center: [location.longitude, location.latitude],
      zoom: 14,
      duration,
    });
    return;
  }

  const bounds = new LngLatBounds();
  locations.forEach((location) => bounds.extend([location.longitude, location.latitude]));
  map.fitBounds(bounds, { padding: 48, maxZoom: 13, duration });
}

export function PotholeMap({ locations }: { locations: PotholeMapLocation[] }) {
  const mapElement = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    if (!mapElement.current || mapRef.current) return undefined;

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: mapElement.current,
        style: azureRasterStyle(mapConfig),
        center: JAMMU_CENTER,
        zoom: 10.5,
        attributionControl: false,
      });
    } catch {
      setMapError('The pothole map is temporarily unavailable.');
      return undefined;
    }

    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    const detachHandlers = attachResilientMapHandlers(map, mapConfig, {
      unavailableMessage: 'The pothole map is temporarily unavailable.',
      onClear: () => setMapError(null),
      onError: (message) => setMapError(message),
    });

    return () => {
      detachHandlers();
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = locations.map((location) =>
      new Marker({ element: markerElement(location) })
        .setLngLat([location.longitude, location.latitude])
        .setPopup(
          new Popup({ offset: 14, closeButton: false }).setText(
            `${location.location} · ${location.severity} severity · Reported by ${location.driver}`,
          ),
        )
        .addTo(map),
    );

    showLocations(map, locations, 300);
  }, [locations]);

  function recenter() {
    const map = mapRef.current;
    if (!map) return;
    showLocations(map, locations, 400);
  }

  return (
    <div className="relative h-[380px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={mapElement} className="h-full w-full" aria-label="Map of detected potholes" />
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-white/80 bg-white/95 px-3 py-2 text-xs font-medium text-slate-700 shadow-sm">
        <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-600 font-bold text-white">
          !
        </span>
        Pothole detected
      </div>
      {mapError ? (
        <p className="absolute left-3 top-3 rounded-lg border border-amber-200 bg-white/95 px-3 py-2 text-xs text-amber-800 shadow-sm">
          {mapError}
        </p>
      ) : null}
      <button
        type="button"
        onClick={recenter}
        className="absolute bottom-3 right-3 z-10 flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-md hover:bg-slate-50"
      >
        Show all
      </button>
    </div>
  );
}
