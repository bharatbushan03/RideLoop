import { env } from '@/lib/env';
import { mapGatewayUrl } from '@/services/maps/azure-maps';
import type { LatLng } from '@/services/navigation/geo';
import { parseAzureRoute, type DrivingGuidance } from '@/services/navigation/guidance-model';
import {
  hydrateRouteCache,
  readCachedRoute,
  readExactCachedRoute,
  rememberRoute,
} from '@/services/navigation/route-cache';

export async function fetchDrivingGuidance(
  origin: LatLng,
  destination: LatLng,
  options?: { refresh?: boolean },
): Promise<DrivingGuidance | null> {
  const started = Date.now();
  await hydrateRouteCache();
  if (!options?.refresh) {
    const exact = readExactCachedRoute(origin, destination);
    if (exact) {
      // #region agent log
      fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'D',location:'guidance.ts:cache',message:'route cache hit',data:{durationMs:Date.now()-started},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      return exact;
    }
  }

  if (!env.apiUrl.trim()) return readCachedRoute(origin, destination);

  const url = mapGatewayUrl(env.apiUrl, '/route/directions/json', {
    query: `${origin.latitude},${origin.longitude}:${destination.latitude},${destination.longitude}`,
    travelMode: 'car',
    routeType: 'shortest',
    instructionsType: 'text',
    routeRepresentation: 'polyline',
  });

  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) return readCachedRoute(origin, destination);
    const guidance = parseAzureRoute(await response.json());
    if (guidance) rememberRoute(origin, destination, guidance);
    // #region agent log
    fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'D',location:'guidance.ts:network',message:'route network result',data:{durationMs:Date.now()-started,ok:response.ok,points:guidance?.points.length??0},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    return guidance ?? readCachedRoute(origin, destination);
  } catch {
    return readCachedRoute(origin, destination);
  }
}
