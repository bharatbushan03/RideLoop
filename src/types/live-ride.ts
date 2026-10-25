import type { PickupStatus, Ride, RideStatus } from '@/types/database';

export type LiveRideRole = 'driver' | 'rider';

export type RidePickupPoint = {
  id: string;
  ride_id: string;
  request_id: string;
  rider_id: string;
  organization_id: string | null;
  pickup_label: string;
  pickup_lat: number;
  pickup_lng: number;
  scheduled_pickup_at: string;
  pickup_status: PickupStatus;
  consecutive_samples: number;
  last_distance_m: number | null;
  last_accuracy_m: number | null;
  approached_at: string | null;
  arrived_at: string | null;
  picked_up_at: string | null;
  confirmed_by: string | null;
  created_at: string;
  updated_at: string;
};

export type LiveLocation = {
  ride_id: string;
  driver_id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  speed_mps: number | null;
  heading_deg: number | null;
  recorded_at: string;
  received_at: string;
  sequence_no: number;
  updated_at: string;
};

export type LiveRideSnapshot = {
  ride: Ride & { status: RideStatus };
  role: LiveRideRole;
  pickupPoints: RidePickupPoint[];
  liveLocation: LiveLocation | null;
  serverTime: string;
};

export type DriverLocationSample = {
  latitude: number;
  longitude: number;
  accuracyM: number;
  speedMps: number | null;
  headingDeg: number | null;
  recordedAt: string;
  sequenceNo: number;
};
