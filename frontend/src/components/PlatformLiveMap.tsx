import { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

import {
  attachResilientMapHandlers,
  azureRasterStyle,
  readAzureMapConfig,
} from '../lib/azure-maps';

setWorkerUrl(workerUrl);

/* Center between all five institutions */
const JAMMU_CENTER: [number, number] = [74.84, 32.77];

const MAP_MARKERS: Array<{ orgId: string; name: string; position: [number, number] }> = [
  { orgId: 'org-miet', name: 'MIET Campus', position: [74.8183, 32.8119] },
  { orgId: 'org-gcet', name: 'GCET Jammu', position: [74.7793, 32.8514] },
  { orgId: 'org-jammu', name: 'Jammu University', position: [74.8694, 32.7183] },
  { orgId: 'org-niet', name: 'NIET Jammu', position: [74.87, 32.73] },
  { orgId: 'org-gmc', name: 'GMC Jammu', position: [74.857, 32.7266] },
];

const mapConfig = readAzureMapConfig();

function markerElement(label: string): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'dashboard-map-marker';
  element.setAttribute('title', label);
  element.setAttribute('aria-label', label);
  element.textContent = '';
  element.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 16h14v-5l-3-5H8l-3 5v5Z" stroke="white" stroke-width="2" stroke-linejoin="round"/><circle cx="8" cy="17" r="2" fill="white"/><circle cx="16" cy="17" r="2" fill="white"/></svg>`;
  return element;
}

export function PlatformLiveMap({ orgId }: { orgId?: string }) {
  const mapElement = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const mountedOrgRef = useRef<string | undefined>(orgId);
  const hasMountedRef = useRef(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const visibleMarkers = orgId
    ? MAP_MARKERS.filter((item) => item.orgId === orgId)
    : MAP_MARKERS;
  const centerPosition = orgId
    ? (visibleMarkers[0]?.position ?? JAMMU_CENTER)
    : JAMMU_CENTER;
  const targetZoom = orgId ? 14 : 10.5;

  useEffect(() => {
    if (!mapElement.current || mapRef.current) return undefined;

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: mapElement.current,
        style: azureRasterStyle(mapConfig),
        center: centerPosition,
        zoom: targetZoom,
        attributionControl: false,
      });
    } catch {
      setMapError('The live road map is temporarily unavailable.');
      return undefined;
    }

    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    const detachHandlers = attachResilientMapHandlers(map, mapConfig, {
      unavailableMessage: 'The live road map is temporarily unavailable.',
      onClear: () => setMapError(null),
      onError: (message) => setMapError(message),
    });

    return () => {
      detachHandlers();
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      hasMountedRef.current = false;
    };
    // Initialized once per mount; org switches update markers and camera below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = visibleMarkers.map((item) =>
      new Marker(markerElement(item.name))
        .setLngLat(item.position)
        .setPopup(new Popup({ offset: 18, closeButton: false }).setText(item.name))
        .addTo(map),
    );

    if (hasMountedRef.current && mountedOrgRef.current !== orgId) {
      map.easeTo({ center: centerPosition, zoom: targetZoom, duration: 400 });
    }
    mountedOrgRef.current = orgId;
    hasMountedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  function recenter() {
    mapRef.current?.easeTo({ center: centerPosition, zoom: targetZoom, duration: 500 });
  }

  return (
    <div className="relative h-[330px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={mapElement} className="h-full w-full" aria-label="Jammu real road map" />
      {mapError ? (
        <div className="absolute left-3 top-3 rounded-lg border border-amber-200 bg-white/95 px-3 py-2 text-xs text-amber-800 shadow-sm">
          {mapError}
        </div>
      ) : null}
      <button
        type="button"
        onClick={recenter}
        className="absolute bottom-3 right-3 z-10 flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-md hover:bg-slate-50"
      >
        Recenter
      </button>
    </div>
  );
}
