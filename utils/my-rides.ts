import type { RideRequestStatus, RideStatus } from '@/types/database';
import type { MyRideTab } from '@/types/rides';

/**
 * My Rides tab classification. Pure — the panel fetches each user's rides and
 * requests once and classifies rows into the Upcoming / Requests / Completed /
 * Cancelled tabs here.
 */

export function classifyDrivingRide(status: RideStatus): MyRideTab {
  switch (status) {
    case 'active':
      return 'upcoming';
    case 'in_progress':
      return 'upcoming';
    case 'completed':
      return 'completed';
    case 'cancelled':
      return 'cancelled';
  }
}

export function classifyRiderRequest(status: RideRequestStatus, rideStatus: RideStatus): MyRideTab {
  switch (status) {
    case 'pending':
      return 'requests';
    case 'accepted':
      return rideStatus === 'completed' ? 'completed' : 'upcoming';
    case 'rejected':
      return 'cancelled';
    case 'cancelled':
      return 'cancelled';
  }
}

type TabCountInput = {
  driving: { status: RideStatus }[];
  requests: { status: RideRequestStatus; ride: { status: RideStatus } }[];
  incoming: { status: RideRequestStatus }[];
};

/** Per-tab item counts, used for the tab labels. */
export function rideTabCounts(input: TabCountInput): Record<MyRideTab, number> {
  const counts: Record<MyRideTab, number> = {
    upcoming: 0,
    requests: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const ride of input.driving) {
    counts[classifyDrivingRide(ride.status)] += 1;
  }
  for (const request of input.requests) {
    counts[classifyRiderRequest(request.status, request.ride.status)] += 1;
  }
  for (const request of input.incoming) {
    if (request.status === 'pending') {
      counts.requests += 1;
    }
  }

  return counts;
}
