/** Azure Maps data-plane helpers shared by the phone map and the maps provider. */

export const AZURE_MAPS_DEFAULT_HOST = 'atlas.microsoft.com';

/** Jammu bias used when a search has no map center. Longitude is x, latitude is y. */
export const AZURE_MAPS_INDIA_BIAS = { latitude: 32.7266, longitude: 74.857 };

const TILESET_BY_STYLE: Record<string, string> = {
  road: 'microsoft.base.road',
  standard: 'microsoft.base.road',
  dark: 'microsoft.base.darkgrey',
  night: 'microsoft.base.darkgrey',
  grayscale_dark: 'microsoft.base.darkgrey',
  satellite: 'microsoft.imagery',
  hybrid: 'microsoft.base.hybrid.road',
  satellite_road_labels: 'microsoft.base.hybrid.road',
};

export type AzureRasterStyle = {
  version: 8;
  sources: {
    'azure-maps': {
      type: 'raster';
      tiles: [string];
      tileSize: 256;
      attribution: string;
    };
  };
  layers: [{ id: 'azure-maps'; type: 'raster'; source: 'azure-maps' }];
};

export function isUsableAzureKey(key: string): boolean {
  const trimmed = key.trim();
  return trimmed.length > 0 && !trimmed.startsWith('your-');
}

export function azureClientIdHeader(clientId: string): Record<string, string> {
  const trimmed = clientId.trim();
  if (!/^[0-9a-f-]{36}$/i.test(trimmed)) return {};
  return { 'x-ms-client-id': trimmed };
}

export function azureMapsHost(domain: string | undefined): string {
  const trimmed = (domain ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    ?.split(':')[0] ?? '';
  if (
    trimmed === 'atlas.microsoft.com' ||
    trimmed.endsWith('.atlas.microsoft.com') ||
    trimmed === 'atlas.azure.us' ||
    trimmed === 'atlas.azure.cn'
  ) {
    return trimmed;
  }
  return AZURE_MAPS_DEFAULT_HOST;
}

export function tilesetForStyle(style: string | undefined): string {
  const key = (style ?? '').trim().toLowerCase();
  return TILESET_BY_STYLE[key] ?? 'microsoft.base.road';
}

export function azureTileTemplate(options: {
  subscriptionKey: string;
  style?: string;
  domain?: string;
}): string {
  const query = new URLSearchParams({
    'api-version': '2024-04-01',
    tilesetId: tilesetForStyle(options.style),
    tileSize: '256',
    'subscription-key': options.subscriptionKey.trim(),
  });
  return `https://${azureMapsHost(options.domain)}/map/tile?${query.toString()}&zoom={z}&x={x}&y={y}`;
}

export function azureRasterStyle(options: {
  subscriptionKey: string;
  style?: string;
  domain?: string;
}): AzureRasterStyle {
  return {
    version: 8,
    sources: {
      'azure-maps': {
        type: 'raster',
        tiles: [azureTileTemplate(options)],
        tileSize: 256,
        attribution: '© Azure Maps, © TomTom',
      },
    },
    layers: [{ id: 'azure-maps', type: 'raster', source: 'azure-maps' }],
  };
}

export function azureServiceUrl(
  path: string,
  params: Record<string, string | number | boolean>,
  options: { subscriptionKey: string; domain?: string },
): string {
  const query = new URLSearchParams({ 'api-version': '1.0' });
  for (const [key, value] of Object.entries(params)) {
    if (value === '' || value == null) continue;
    query.set(key, String(value));
  }
  query.set('subscription-key', options.subscriptionKey.trim());
  return `https://${azureMapsHost(options.domain)}${path}?${query.toString()}`;
}
