const DEFAULT_HOST = 'atlas.microsoft.com';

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

export type AzureMapConfig = {
  subscriptionKey: string;
  clientId: string;
  domain: string;
  style: string;
  configured: boolean;
};

function envValue(name: string): string {
  return String((import.meta.env as Record<string, string | undefined>)[name] || '').trim();
}

export function azureMapsHost(domain: string): string {
  const trimmed = domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];
  if (
    trimmed === 'atlas.microsoft.com' ||
    trimmed.endsWith('.atlas.microsoft.com') ||
    trimmed === 'atlas.azure.us' ||
    trimmed === 'atlas.azure.cn'
  ) {
    return trimmed;
  }
  return DEFAULT_HOST;
}

export function readAzureMapConfig(): AzureMapConfig {
  const subscriptionKey = envValue('VITE_AZURE_MAPS_SUBSCRIPTION_KEY');
  const styleValue = envValue('VITE_AZURE_MAPS_STYLE');
  const clientId = envValue('VITE_AZURE_MAPS_CLIENT_ID');
  return {
    subscriptionKey,
    clientId: /^[0-9a-f-]{36}$/i.test(clientId) ? clientId : '',
    domain: azureMapsHost(envValue('VITE_AZURE_MAPS_DOMAIN')),
    style: styleValue && !styleValue.startsWith('your-') ? styleValue : 'road',
    configured: Boolean(subscriptionKey && !subscriptionKey.startsWith('your-')),
  };
}

export function azureTileTemplate(config: AzureMapConfig, z = '{z}', x = '{x}', y = '{y}'): string {
  const tilesetId = TILESET_BY_STYLE[config.style.toLowerCase()] || 'microsoft.base.road';
  const query = new URLSearchParams({
    'api-version': '2024-04-01',
    tilesetId,
    tileSize: '256',
    'subscription-key': config.subscriptionKey,
  });
  return `https://${config.domain}/map/tile?${query.toString()}&zoom=${z}&x=${x}&y=${y}`;
}

export function azureRasterStyle(config: AzureMapConfig) {
  return {
    version: 8 as const,
    sources: {
      'azure-maps': {
        type: 'raster' as const,
        tiles: [azureTileTemplate(config)],
        tileSize: 256,
        attribution: '© Azure Maps, © TomTom',
      },
    },
    layers: [{ id: 'azure-maps', type: 'raster' as const, source: 'azure-maps' }],
  };
}

export function azureHeaders(config: AzureMapConfig): HeadersInit {
  return config.clientId
    ? { Accept: 'application/json', 'x-ms-client-id': config.clientId }
    : { Accept: 'application/json' };
}

export function azureSearchUrl(config: AzureMapConfig, path: string, params: Record<string, string>): string {
  const query = new URLSearchParams({ 'api-version': '1.0', ...params });
  query.set('subscription-key', config.subscriptionKey);
  return `https://${config.domain}${path}?${query.toString()}`;
}
