import AsyncStorage from '@react-native-async-storage/async-storage';

import type { LiveRideSnapshot } from '@/types/live-ride';

const storageKey = (rideId: string) => `greencommute:live-ride:v1:${rideId}`;

const memory = new Map<string, LiveRideSnapshot>();

export function peekLiveRide(rideId: string): LiveRideSnapshot | undefined {
  return memory.get(rideId);
}

export function rememberLiveRide(snapshot: LiveRideSnapshot): void {
  if (!snapshot?.ride?.id) return;
  memory.set(snapshot.ride.id, snapshot);
  void AsyncStorage.setItem(storageKey(snapshot.ride.id), JSON.stringify(snapshot)).catch(
    () => undefined,
  );
}

export async function hydrateLiveRide(rideId: string): Promise<LiveRideSnapshot | null> {
  const stored = memory.get(rideId);
  if (stored) return stored;
  try {
    const raw = await AsyncStorage.getItem(storageKey(rideId));
    if (!raw) return null;
    const snapshot = JSON.parse(raw) as LiveRideSnapshot;
    if (!snapshot?.ride?.id) return null;
    memory.set(rideId, snapshot);
    return snapshot;
  } catch {
    return null;
  }
}
