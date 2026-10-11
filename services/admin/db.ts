import { supabase } from '@/lib/supabase';
import { getPilotConfigFlags, getPilotMode } from '@/services/pilot/db';
import type { AppRole, Json } from '@/types/database';
import type {
  AdminAuditLogEntry,
  AdminDriverVerificationItem,
  AdminRatingReport,
  AdminReport,
  AdminRide,
  AdminRideRequest,
  AdminRole,
  AdminSafetyEvent,
  AdminUser,
} from '@/types/admin';
import type { DriverVerificationItemType, VerificationStatus } from '@/types/verification';

// Supabase client's generated typegen union doesn't include the newest RPCs.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (supabase.rpc as any).bind(supabase);

export async function fetchMyRole(): Promise<AdminRole> {
  const { data, error } = await supabase.rpc('user_role');
  if (error) {
    throw error;
  }

  return (data ?? 'user') as AdminRole;
}

export async function createOrganization(input: {
  name: string;
  hub: string;
  latitude: number;
  longitude: number;
}) {
  const { data, error } = await rpc('admin_create_organization', {
    p_name: input.name.trim(),
    p_transport_hub: input.hub.trim(),
    p_transport_hub_lat: input.latitude,
    p_transport_hub_lng: input.longitude,
  });
  if (error) throw error;
  return data;
}

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  const { data, error } = await supabase.rpc('admin_list_users');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    userId: row.user_id as string,
    fullName: (row.full_name as string | null) ?? null,
    roleHint: row.role_hint as AdminUser['roleHint'],
    accountStatus: row.account_status as AdminUser['accountStatus'],
    verificationStatus: row.verification_status as AdminUser['verificationStatus'],
    driverVerificationComplete: Boolean(row.driver_verification_complete),
    role: row.role as AdminRole,
  }));
}

export async function fetchAdminPilotMode(): Promise<'allowlist' | 'open' | 'closed'> {
  return getPilotMode();
}

/** Pilot feature flags (read via the anon/authenticated-safe RPC — the
 *  pilot_config table itself is not client-readable under RLS). */
export type PilotConfigEntry = {
  key: string;
  value: boolean;
};

export async function fetchAdminPilotConfig(): Promise<PilotConfigEntry[]> {
  return getPilotConfigFlags();
}

export async function fetchAdminRides(): Promise<AdminRide[]> {
  const { data, error } = await supabase.rpc('admin_list_rides');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    rideId: row.ride_id as string,
    driverId: row.driver_id as string,
    driverName: (row.driver_name as string | null) ?? null,
    startLabel: row.start_label as string,
    endLabel: row.end_label as string,
    departureTime: row.departure_time as string,
    seatsAvailable: row.seats_available as number,
    pricePerKm: (row.price_per_km as number | null) ?? null,
    isFree: Boolean(row.is_free),
    status: row.status as AdminRide['status'],
    acceptedCount: row.accepted_count as number,
    createdAt: row.created_at as string,
  }));
}

export async function fetchAdminRideRequests(): Promise<AdminRideRequest[]> {
  const { data, error } = await supabase.rpc('admin_list_ride_requests');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    requestId: row.request_id as string,
    rideId: row.ride_id as string,
    riderId: row.rider_id as string,
    riderName: (row.rider_name as string | null) ?? null,
    driverName: (row.driver_name as string | null) ?? null,
    route: row.route as string,
    status: row.status as AdminRideRequest['status'],
    createdAt: row.created_at as string,
  }));
}

export async function fetchAdminReports(): Promise<AdminReport[]> {
  const { data, error } = await supabase.rpc('admin_list_reports');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    reportId: row.report_id as string,
    reporterName: (row.reporter_name as string | null) ?? null,
    reportedUserName: (row.reported_user_name as string | null) ?? null,
    rideId: (row.ride_id as string | null) ?? null,
    reason: row.reason as string,
    details: (row.details as string | null) ?? null,
    status: row.status as AdminReport['status'],
    resolvedByName: (row.resolved_by_name as string | null) ?? null,
    resolvedAt: (row.resolved_at as string | null) ?? null,
    createdAt: row.created_at as string,
  }));
}

export async function fetchAdminRatingReports(): Promise<AdminRatingReport[]> {
  const { data, error } = await supabase.rpc('admin_list_rating_reports');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    reportId: row.report_id as string,
    ratingId: row.rating_id as string,
    reporterName: (row.reporter_name as string | null) ?? null,
    rateeName: (row.ratee_name as string | null) ?? null,
    score: row.score as number,
    comment: (row.comment as string | null) ?? null,
    reason: row.reason as string,
    status: row.status as string,
    resolvedAt: (row.resolved_at as string | null) ?? null,
    createdAt: row.created_at as string,
  }));
}

export async function fetchAdminSafetyEvents(): Promise<AdminSafetyEvent[]> {
  const { data, error } = await supabase.rpc('admin_list_safety_events');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    eventId: row.event_id as string,
    userName: (row.user_name as string | null) ?? null,
    eventType: row.event_type as AdminSafetyEvent['eventType'],
    rideId: (row.ride_id as string | null) ?? null,
    targetUserName: (row.target_user_name as string | null) ?? null,
    metadata: (row.metadata as Json) ?? {},
    reviewedAt: (row.reviewed_at as string | null) ?? null,
    reviewedByName: (row.reviewed_by_name as string | null) ?? null,
    reviewNotes: (row.review_notes as string | null) ?? null,
    createdAt: row.created_at as string,
  }));
}

export async function fetchAdminAuditLog(): Promise<AdminAuditLogEntry[]> {
  const { data, error } = await supabase.rpc('admin_list_audit_logs');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    logId: row.log_id as string,
    actorName: (row.actor_name as string | null) ?? null,
    action: row.action as string,
    targetType: row.target_type as string,
    targetId: row.target_id as string,
    changes: (row.changes as Json) ?? {},
    reason: (row.reason as string | null) ?? null,
    createdAt: row.created_at as string,
  }));
}

export async function fetchAdminDriverVerifications(): Promise<AdminDriverVerificationItem[]> {
  const { data, error } = await supabase.rpc('admin_list_driver_verifications');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    userId: row.user_id as string,
    fullName: (row.full_name as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    verificationType: row.verification_type as AdminDriverVerificationItem['verificationType'],
    status: row.status as VerificationStatus,
    isDevMock: Boolean(row.is_dev_mock),
    notes: (row.notes as string | null) ?? null,
    documentUrl: (row.document_url as string | null) ?? null,
    documentUrlBack: (row.document_url_back as string | null) ?? null,
    metadata: (row.metadata as Record<string, unknown> | null) ?? undefined,
    verifiedAt: (row.verified_at as string | null) ?? null,
    expiresAt: (row.expires_at as string | null) ?? null,
  }));
}

export async function rpcAdminSetUserRole(userId: string, role: AppRole): Promise<void> {
  const { error } = await supabase.rpc('admin_set_user_role', {
    p_user_id: userId,
    p_role: role,
  });
  if (error) {
    throw error;
  }
}

/** Set the pilot mode. Admin only. */
export async function rpcAdminSetPilotMode(mode: 'allowlist' | 'open' | 'closed'): Promise<void> {
  const { error } = await rpc('set_pilot_mode', {
    p_mode: mode,
  });
  if (error) {
    throw error;
  }
}

/** Get the current pilot mode. */
export async function rpcAdminGetPilotMode(): Promise<'allowlist' | 'open' | 'closed'> {
  return getPilotMode();
}

/** Check if a user is allowed in the pilot. */
export async function rpcAdminIsUserPilotAllowed(userId: string): Promise<boolean> {
  const { data } = await rpc('is_user_pilot_allowed', {
    p_user_id: userId,
  });
  return (data as boolean | null) === true;
}

export async function rpcAdminAcknowledgeSafetyEvent(
  eventId: string,
  reason: string,
): Promise<void> {
  const { error } = (
    (await supabase.rpc('admin_acknowledge_safety_event', {
      p_event_id: eventId,
      p_reason: reason,
    })) as any
  ).error;
  if (error) {
    throw error;
  }
}

export async function rpcAdminDeactivateRide(rideId: string, reason: string): Promise<void> {
  const { error } = (
    (await supabase.rpc('admin_deactivate_ride', {
      p_ride_id: rideId,
      p_reason: reason,
    })) as any
  ).error;
  if (error) {
    throw error;
  }
}

export async function rpcAdminReactivateUser(userId: string, reason: string): Promise<void> {
  const { error } = (
    (await supabase.rpc('admin_reactivate_user', {
      p_user_id: userId,
      p_reason: reason,
    })) as any
  ).error;
  if (error) {
    throw error;
  }
}

export async function rpcAdminResolveRatingReport(
  reportId: string,
  status: 'dismissed' | 'removed',
): Promise<void> {
  const { error } = await rpc('admin_resolve_rating_report', {
    p_report_id: reportId,
    p_status: status,
  });
  if (error) {
    throw error;
  }
}

export async function rpcAdminResolveReport(
  reportId: string,
  status: 'dismissed' | 'actioned',
  reason: string,
): Promise<void> {
  const { error } = (
    (await supabase.rpc('admin_resolve_report', {
      p_report_id: reportId,
      p_status: status,
      p_reason: reason,
    })) as any
  ).error;
  if (error) {
    throw error;
  }
}

export async function rpcAdminSetDriverVerification(
  userId: string,
  verificationType: DriverVerificationItemType,
  status: VerificationStatus,
  notes: string,
): Promise<void> {
  const { error } = (
    (await supabase.rpc('admin_set_driver_verification', {
      p_user_id: userId,
      p_verification_type: verificationType,
      p_status: status,
      p_notes: notes,
    })) as any
  ).error;
  if (error) {
    throw error;
  }
}

export async function rpcAdminSuspendUser(userId: string, reason: string): Promise<void> {
  const { error } = (
    (await supabase.rpc('admin_suspend_user', {
      p_user_id: userId,
      p_reason: reason,
    })) as any
  ).error;
  if (error) {
    throw error;
  }
}
