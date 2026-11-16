function apiOrigin(): string {
  const configured = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return '';
}

export type AzureMapConfig = {
  apiUrl: string;
  style: string;
  configured: boolean;
};

function envValue(name: string): string {
  return String((import.meta.env as Record<string, string | undefined>)[name] || '').trim();
}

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

export function azureRasterStyle(config: AzureMapConfig) {
  return {
    version: 8 as const,
    sources: {
      'azure-maps': {
        type: 'raster' as const,
        tiles: [azureTileTemplate(config)],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors, © CARTO',
      },
    },
    layers: [{ id: 'azure-maps', type: 'raster' as const, source: 'azure-maps' }],
  };
}

export function azureHeaders(): HeadersInit {
  return { Accept: 'application/json' };
}

export function azureSearchUrl(config: AzureMapConfig, path: string, params: Record<string, string>): string {
  const query = new URLSearchParams(params);
  return `${config.apiUrl.replace(/\/+$/, '')}/api/maps/azure${path}?${query.toString()}`;
}
