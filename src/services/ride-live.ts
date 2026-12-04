import { createRealtimeChannel, supabase } from '@/lib/supabase';
import { apiJson } from '@/lib/api';
import { performanceEvent } from '@/lib/performance';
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
  onMembershipChange?: () => void,
): () => void {
  const subscribedAt = Date.now();
  const channel = createRealtimeChannel(`ride-live:${rideId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'ride_live_locations',
        filter: `ride_id=eq.${rideId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        const sourceTime = row.recorded_at ?? row.updated_at;
        const sourceMs = typeof sourceTime === 'string' ? Date.parse(sourceTime) : NaN;
        performanceEvent('realtime.update', {
          rideId,
          table: 'ride_live_locations',
          eventType: payload.eventType,
          latencyMs: Number.isFinite(sourceMs) ? Math.max(0, Date.now() - sourceMs) : null,
        });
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
        performanceEvent('realtime.update', {
          rideId,
          table: 'ride_pickup_points',
          eventType: payload.eventType,
        });
        if (payload.eventType !== 'DELETE') {
          onPickup(payload.new as unknown as RidePickupPoint);
        } else {
          onMembershipChange?.();
        }
      },
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'rides', filter: `id=eq.${rideId}` },
      (payload) => onRideStatus(payload.new as unknown as Partial<LiveRideSnapshot['ride']>),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'ride_requests', filter: `ride_id=eq.${rideId}` },
      () => onMembershipChange?.(),
    )
    .subscribe((status) => {
      const connected = status === 'SUBSCRIBED';
      performanceEvent('realtime.connection', {
        rideId,
        status,
        subscribeMs: connected ? Date.now() - subscribedAt : null,
      });
      onConnection(connected);
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
