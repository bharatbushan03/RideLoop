import { supabase } from '@/lib/supabase';
import { apiJson } from '@/lib/api';
import type {
  DriverLocationSample,
  LiveRideSnapshot,
  LiveLocation,
  RidePickupPoint,
} from '@/types/live-ride';

export async function fetchLiveRide(rideId: string): Promise<LiveRideSnapshot> {
  return apiJson<LiveRideSnapshot>(`/api/mobile/rides/${encodeURIComponent(rideId)}/live`);
}

export async function publishDriverLocation(
  rideId: string,
  sample: DriverLocationSample,
): Promise<{ accepted: boolean; reason?: string }> {
  return apiJson<{ accepted: boolean; reason?: string }>(
    `/api/mobile/rides/${encodeURIComponent(rideId)}/location`,
    { method: 'POST', body: JSON.stringify(sample) },
  );
}

export async function confirmRidePickup(pickupPointId: string): Promise<RidePickupPoint> {
  return apiJson<RidePickupPoint>(
    `/api/mobile/pickups/${encodeURIComponent(pickupPointId)}/confirm`,
    { method: 'POST' },
  );
}

export function subscribeToRideLiveUpdates(
  rideId: string,
  onLocation: (location: LiveLocation | null) => void,
  onPickup: (pickup: RidePickupPoint) => void,
  onRideStatus: (ride: Partial<LiveRideSnapshot['ride']>) => void,
  onConnection: (connected: boolean) => void,
): () => void {
  const channel = supabase
    .channel(`ride-live:${rideId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'ride_live_locations',
        filter: `ride_id=eq.${rideId}`,
      },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          onLocation(null);
          return;
        }
        onLocation(payload.new as unknown as LiveLocation);
      },
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'ride_pickup_points', filter: `ride_id=eq.${rideId}` },
      (payload) => {
        if (payload.eventType !== 'DELETE') {
          onPickup(payload.new as unknown as RidePickupPoint);
        }
      },
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'rides', filter: `id=eq.${rideId}` },
      (payload) => onRideStatus(payload.new as unknown as Partial<LiveRideSnapshot['ride']>),
    )
    .subscribe((status) => onConnection(status === 'SUBSCRIBED'));

  return () => {
    void supabase.removeChannel(channel);
  };
}
