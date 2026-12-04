import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  cachedRouteForPosition,
  routeCellKey,
  type DrivingGuidance,
  type StoredRoute,
} from '@/services/navigation/guidance-model';
import type { LatLng } from '@/services/navigation/geo';

const STORAGE_KEY = 'greencommute:route-cache:v1';
const MAX_ROUTES = 8;

type PersistedRoute = StoredRoute & { savedAt: number };

const memory = new Map<string, PersistedRoute>();
let hydrated: Promise<void> | null = null;

export function hydrateRouteCache(): Promise<void> {
  if (!hydrated) {
    hydrated = (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const rows = JSON.parse(raw) as PersistedRoute[];
        if (!Array.isArray(rows)) return;
        for (const row of rows) {
          if (!row?.origin || !row.destination || !row.guidance?.points?.length) continue;
          memory.set(routeCellKey(row.origin, row.destination), row);
        }
      } catch {
        // A bad cache entry should not block navigation.
      }
    })();
  }
  return hydrated;
}

export function readCachedRoute(origin: LatLng, destination: LatLng): DrivingGuidance | null {
  return cachedRouteForPosition([...memory.values()], origin, destination);
}

export function readExactCachedRoute(origin: LatLng, destination: LatLng): DrivingGuidance | null {
  const stored = memory.get(routeCellKey(origin, destination));
  return stored && stored.guidance.points.length >= 2 ? stored.guidance : null;
}

export function rememberRoute(origin: LatLng, destination: LatLng, guidance: DrivingGuidance): void {
  if (guidance.points.length < 2) return;
  const key = routeCellKey(origin, destination);
  memory.set(key, { origin, destination, guidance, savedAt: Date.now() });
  if (memory.size > MAX_ROUTES) {
    const oldest = [...memory.entries()].sort((left, right) => left[1].savedAt - right[1].savedAt)[0];
    if (oldest) memory.delete(oldest[0]);
  }
  void persistRoutes();
}

async function persistRoutes(): Promise<void> {
  try {
    const rows = [...memory.values()]
      .sort((left, right) => right.savedAt - left.savedAt)
      .slice(0, MAX_ROUTES);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  } catch {
    // The in-memory copy still serves this session.
  }
}
