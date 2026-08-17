import type { RideStatus } from '@/types/database';
import type { EmergencyContactRow } from '@/types/database';
import type { RideSearchResult } from '@/types/rides';

export type EmergencyContact = EmergencyContactRow;

export interface EmergencyContactDraft {
  fullName: string;
  phone: string;
  relationship: string;
}

export interface ContactDraftErrors {
  fullName?: string;
  phone?: string;
}

export const MAX_EMERGENCY_CONTACTS = 3;

export interface RideVehicle {
  vehicle_make: string | null;
  vehicle_model: string | null;
  vehicle_color: string | null;
  vehicle_plate: string | null;
}

export function vehicleLine(vehicle: RideVehicle | null | undefined): string | null {
  if (!vehicle) {
    return null;
  }
  const parts = [vehicle.vehicle_color, vehicle.vehicle_make, vehicle.vehicle_model].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(' ') : null;
}

/** Participant snapshot shown in the Safety Center's active-trip card. */
export interface TripParticipant {
  userId: string | null;
  fullName: string | null;
  identityVerified: boolean | null;
}

/**
 * Context for the active-trip safety view. Built from the user's own ride
 * data (My Rides) or from a ride they browsed in Find Ride (no contact or
 * phone data is ever carried here — only public profile fields).
 */
export interface TripSafetyContext {
  rideId: string;
  route: string;
  departureTime: string;
  rideStatus: RideStatus;
  isDriver: boolean;
  driver: TripParticipant;
  passengers: TripParticipant[];
  vehicle: RideVehicle | null;
}

export interface SafetyCenterParams {
  rideId?: string;
  /**
   * A ride the user browsed but does not (yet) participate in — used by the
   * Find Ride entry point so report/block and share work without revealing
   * anything beyond public profile fields.
   */
  ride?: RideSearchResult;
}

export type ReportReasonOptionKey = 'unsafe_behavior' | 'harassment' | 'scam' | 'no_show' | 'other';

export interface ReportReasonOption {
  key: ReportReasonOptionKey;
  label: string;
}

export const REPORT_REASON_OPTIONS: ReportReasonOption[] = [
  { key: 'unsafe_behavior', label: 'Unsafe driving or behavior' },
  { key: 'harassment', label: 'Harassment or discrimination' },
  { key: 'scam', label: 'Scam or payment issue' },
  { key: 'no_show', label: 'Did not show up' },
  { key: 'other', label: 'Something else' },
];

export const REPORT_REASON_LABELS: Record<ReportReasonOptionKey, string> = {
  unsafe_behavior: 'Unsafe driving or behavior',
  harassment: 'Harassment or discrimination',
  scam: 'Scam or payment issue',
  no_show: 'Did not show up',
  other: 'Something else',
};

/** Honest result of the SOS flow — exactly what the app actually did. */
export interface SosDispatchResult {
  /** 'no_integration' = nothing was dispatched (the pilot default). */
  status: 'no_integration' | 'dispatched';
  channel: string;
  contactsNotified: number;
}

export interface SosResult {
  eventId: string;
  contactsConfigured: number;
  dispatch: SosDispatchResult;
}
