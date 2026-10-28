import type { LiveRideSnapshot, RidePickupPoint } from '@/types/live-ride';

function older(next?: string | null, previous?: string | null) {
  return Boolean(next && previous && Date.parse(next) < Date.parse(previous));
}

export function mergeLiveRideStatus(current: LiveRideSnapshot['ride'], next: Partial<LiveRideSnapshot['ride']>) {
  if (older(next.updated_at, current.updated_at)) return current;
  // Terminal ride states cannot be resurrected by an out-of-order live event.
  if (['completed', 'cancelled'].includes(current.status) && next.status &&
      !['completed', 'cancelled'].includes(next.status)) return current;
  return { ...current, ...next };
}

export function mergeLivePickup(current: RidePickupPoint, next: RidePickupPoint) {
  return older(next.updated_at, current.updated_at) ? current : { ...current, ...next };
}
