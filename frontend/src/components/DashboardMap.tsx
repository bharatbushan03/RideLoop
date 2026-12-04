import { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

import {
  attachResilientMapHandlers,
  azureRasterStyle,
  readAzureMapConfig,
} from '../lib/azure-maps';

setWorkerUrl(workerUrl);

type DashboardOrganization = {
  id: string;
  name: string;
  activeRides?: number;
};

type Hub = {
  latitude: number;
  longitude: number;
};

const HUBS: Record<string, Hub> = {
  'MIET Campus': { latitude: 32.8119, longitude: 74.8183 },
  'NIET Jammu': { latitude: 32.73, longitude: 74.87 },
  'GCET Jammu': { latitude: 32.8514, longitude: 74.7793 },
  'Jammu University': { latitude: 32.7183, longitude: 74.8694 },
  'GMC Jammu': { latitude: 32.7266, longitude: 74.857 },
};

/* Center roughly between all five institutions */
const DEFAULT_HUB: Hub = { latitude: 32.77, longitude: 74.84 };
const mapConfig = readAzureMapConfig();

function hubFor(name: string, index: number): Hub {
  return HUBS[name] || {
    latitude: DEFAULT_HUB.latitude + (index % 3) * 0.008,
    longitude: DEFAULT_HUB.longitude + (index % 3) * 0.009,
  };
}

function markerElement(rides: number): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'dashboard-map-marker';
  element.textContent = String(rides);
  element.title = `${rides} active rides`;
  return element;
}

export function DashboardMap({ organizations }: { organizations: DashboardOrganization[] }) {
  const mapElement = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    if (!mapElement.current || mapRef.current) return undefined;

    const singleOrgHub = organizations.length === 1 ? hubFor(organizations[0].name, 0) : null;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: mapElement.current,
        style: azureRasterStyle(mapConfig),
        center: singleOrgHub
          ? [singleOrgHub.longitude, singleOrgHub.latitude]
          : [DEFAULT_HUB.longitude, DEFAULT_HUB.latitude],
        zoom: singleOrgHub ? 14 : 10.5,
        attributionControl: false,
      });
    } catch {
      setMapError('Traffic map is unavailable. Showing ride activity markers instead.');
      return undefined;
    }

    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    const detachHandlers = attachResilientMapHandlers(map, mapConfig, {
      unavailableMessage: 'Traffic map is unavailable. Showing ride activity markers instead.',
      onClear: () => setMapError(null),
      onError: (message) => setMapError(message),
    });

    map.on('load', () => {
      setMapError(null);
      map.addSource('ride-routes', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: organizations.slice(0, 5).map((organization, index) => {
            const hub = hubFor(organization.name, index);
            return {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [hub.longitude - 0.025, hub.latitude - 0.014],
                  [hub.longitude, hub.latitude],
                ],
              },
            };
          }),
        },
      });
      map.addLayer({
        id: 'ride-routes',
        type: 'line',
        source: 'ride-routes',
        paint: {
          'line-color': '#10b981',
          'line-width': 3,
          'line-opacity': 0.75,
        },
      });
    });

    return () => {
      detachHandlers();
      map.remove();
      mapRef.current = null;
    };
  }, [organizations]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = organizations.map((organization, index) => {
      const hub = hubFor(organization.name, index);
      const rides = organization.activeRides ?? 0;
      const marker = new Marker(markerElement(rides))
        .setLngLat([hub.longitude, hub.latitude])
        .addTo(map);
      return marker;
    });
    return () => markers.forEach((marker) => marker.remove());
  }, [organizations]);

  return (
    <div className="relative h-[330px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={mapElement} className="h-full w-full" aria-label="Active rides traffic map" />
      <div className="pointer-events-none absolute left-4 top-4 rounded-lg border border-white/80 bg-white/95 px-3 py-2 shadow-sm">
        <p className="text-sm font-semibold text-slate-900">Ride traffic</p>
        <p className="mt-0.5 text-xs text-slate-500">Active rides by hub</p>
      </div>
      <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-2 rounded-lg border border-white/80 bg-white/95 px-3 py-2 text-xs text-slate-600 shadow-sm">
        <span className="h-2.5 w-2.5 rounded-full bg-brand-500" />
        Active ride activity
      </div>
      {mapError ? (
        <p className="absolute bottom-4 right-4 max-w-[220px] rounded-lg bg-white/95 px-3 py-2 text-xs text-amber-800 shadow-sm">
          {mapError}
        </p>
      ) : null}
    </div>
  );
}
