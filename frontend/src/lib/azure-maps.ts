import type { Map as MapLibreMap, RasterTileSource } from 'maplibre-gl';

export const MAP_SOURCE_ID = 'azure-maps';

const DARK_STYLES = new Set(['dark', 'night', 'grayscale_dark']);
const OSM_TILES = ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'];
const CARTO_VOYAGER_TILES = ['https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'];
const CARTO_DARK_TILES = ['https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png'];

type TileTier = 'proxy' | 'osm' | 'carto' | 'failed';

let proxyProbeCache: { key: string; ok: boolean; expiresAt: number } | null = null;
let proxyProbeInFlight: { key: string; promise: Promise<boolean> } | null = null;

function envValue(name: string): string {
  return String((import.meta.env as Record<string, string | undefined>)[name] || '').trim();
}

function apiOrigin(): string {
  const configured = envValue('VITE_API_URL').replace(/\/+$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return '';
}

export type AzureMapConfig = {
  apiUrl: string;
  style: string;
  configured: boolean;
};

export function readAzureMapConfig(): AzureMapConfig {
  const apiUrl = apiOrigin();
  const styleValue = envValue('VITE_AZURE_MAPS_STYLE');
  return {
    apiUrl,
    style: styleValue && !styleValue.startsWith('your-') ? styleValue : 'road',
    configured: Boolean(apiUrl),
  };
}

export function azureTileTemplate(config: AzureMapConfig, z = '{z}', x = '{x}', y = '{y}'): string {
  const style = encodeURIComponent(config.style || 'road');
  return `${config.apiUrl.replace(/\/+$/, '')}/api/maps/tile?style=${style}&zoom=${z}&x=${x}&y=${y}`;
}

export function directTileTemplates(style: string, provider: 'osm' | 'carto'): string[] {
  if (provider === 'osm') return OSM_TILES;
  return DARK_STYLES.has(style.toLowerCase()) ? CARTO_DARK_TILES : CARTO_VOYAGER_TILES;
}

export function azureRasterStyle(config: AzureMapConfig) {
  const initialTiles = config.configured
    ? [azureTileTemplate(config)]
    : directTileTemplates(config.style, 'osm');

  return {
    version: 8 as const,
    sources: {
      [MAP_SOURCE_ID]: {
        type: 'raster' as const,
        tiles: initialTiles,
        tileSize: 256,
        attribution: '© OpenStreetMap contributors',
      },
    },
    layers: [{ id: MAP_SOURCE_ID, type: 'raster' as const, source: MAP_SOURCE_ID }],
  };
}

export function isMapAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; message?: unknown };
  if (candidate.name === 'AbortError') return true;
  const message = typeof candidate.message === 'string' ? candidate.message : '';
  return /\b(aborted|abort|cancelled|canceled)\b/i.test(message);
}

/**
 * Verifies that the API map tile proxy returns an actual image tile
 * (rejecting SPA HTML fallbacks, 404s, and 5xx proxy errors).
 */
export async function isProxyTileHealthy(config: AzureMapConfig): Promise<boolean> {
  if (!config.configured) return false;
  const probeUrl = azureTileTemplate(config, '12', '2899', '1653');
  const now = Date.now();
  if (proxyProbeCache && proxyProbeCache.key === probeUrl && proxyProbeCache.expiresAt > now) {
    return proxyProbeCache.ok;
  }
  if (proxyProbeInFlight && proxyProbeInFlight.key === probeUrl) {
    return proxyProbeInFlight.promise;
  }

  const promise = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 4500) : undefined;
    try {
      const response = await fetch(probeUrl, controller ? { signal: controller.signal } : undefined);
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const ok = response.ok && contentType.startsWith('image/');
      proxyProbeCache = { key: probeUrl, ok, expiresAt: Date.now() + (ok ? 60_000 : 15_000) };
      return ok;
    } catch {
      proxyProbeCache = { key: probeUrl, ok: false, expiresAt: Date.now() + 15_000 };
      return false;
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
      if (proxyProbeInFlight?.key === probeUrl) proxyProbeInFlight = null;
    }
  })();

  proxyProbeInFlight = { key: probeUrl, promise };
  return promise;
}

type ResilientMapOptions = {
  unavailableMessage: string;
  onError: (message: string, error?: unknown) => void;
  onClear: () => void;
};

/**
 * Keeps MapLibre raster maps online across local demo mode, static deployments,
 * and transient upstream tile errors by failing over from API proxy -> OSM -> CARTO.
 */
export function attachResilientMapHandlers(
  map: MapLibreMap,
  config: AzureMapConfig,
  { unavailableMessage, onError, onClear }: ResilientMapOptions,
): () => void {
  let disposed = false;
  let tier: TileTier = config.configured ? 'proxy' : 'osm';
  let pendingStyledata = false;

  function applyCurrentTierTiles() {
    if (disposed || (tier !== 'osm' && tier !== 'carto')) return;
    const source = map.getSource(MAP_SOURCE_ID) as RasterTileSource | undefined;
    if (source && typeof source.setTiles === 'function') {
      source.setTiles(directTileTemplates(config.style, tier));
      return;
    }
    if (!pendingStyledata) {
      pendingStyledata = true;
      map.once('styledata', () => {
        pendingStyledata = false;
        applyCurrentTierTiles();
      });
    }
  }

  function advanceTo(next: 'osm' | 'carto') {
    tier = next;
    applyCurrentTierTiles();
    onClear();
  }

  if (tier === 'proxy') {
    void isProxyTileHealthy(config).then((ok) => {
      if (!disposed && !ok && tier === 'proxy') {
        advanceTo('osm');
      }
    });
  }

  map.on('load', () => {
    if (!disposed) onClear();
  });

  map.on('sourcedata', (event) => {
    if (disposed) return;
    if (event.sourceId === MAP_SOURCE_ID && event.isSourceLoaded) {
      onClear();
    }
  });

  map.on('error', (event) => {
    if (disposed || isMapAbortError(event?.error)) return;
    const sourceId = (event as { sourceId?: unknown } | undefined)?.sourceId;
    if (typeof sourceId === 'string' && sourceId !== MAP_SOURCE_ID) {
      onError(unavailableMessage, event.error);
      return;
    }

    if (tier === 'proxy') {
      advanceTo('osm');
      return;
    }
    if (tier === 'osm') {
      advanceTo('carto');
      return;
    }

    tier = 'failed';
    onError(unavailableMessage, event.error);
  });

  return () => {
    disposed = true;
  };
}

export function azureHeaders(): HeadersInit {
  return { Accept: 'application/json' };
}

export function azureSearchUrl(config: AzureMapConfig, path: string, params: Record<string, string>): string {
  const query = new URLSearchParams(params);
  return `${config.apiUrl.replace(/\/+$/, '')}/api/maps/azure${path}?${query.toString()}`;
}
