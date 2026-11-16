/** Map helpers for the phone. Tiles and search go through the API, which holds the Azure key. */

/** Jammu bias used when a search has no map center. Longitude is x, latitude is y. */
export const AZURE_MAPS_INDIA_BIAS = { latitude: 32.7266, longitude: 74.857 };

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

function apiOrigin(apiUrl: string): string {
  return apiUrl.trim().replace(/\/+$/, '');
}

export function azureTileTemplate(options: { apiUrl: string; style?: string }): string {
  const style = encodeURIComponent((options.style || 'road').trim() || 'road');
  return `${apiOrigin(options.apiUrl)}/api/maps/tile?style=${style}&zoom={z}&x={x}&y={y}`;
}

export function azureRasterStyle(options: { apiUrl: string; style?: string }): AzureRasterStyle {
  return {
    version: 8,
    sources: {
      'azure-maps': {
        type: 'raster',
        tiles: [azureTileTemplate(options)],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors, © CARTO',
      },
    },
    layers: [{ id: 'azure-maps', type: 'raster', source: 'azure-maps' }],
  };
}

export function mapGatewayUrl(
  apiUrl: string,
  path: string,
  params: Record<string, string | number | boolean>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === '' || value == null) continue;
    query.set(key, String(value));
  }
  return `${apiOrigin(apiUrl)}/api/maps/azure${path}?${query.toString()}`;
}
