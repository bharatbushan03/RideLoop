import type {
  AccountStatus,
  AppRole,
  DriverVerificationType,
  Json,
  RideRequestStatus,
  RideStatus,
  RoleHint,
  SafetyEventType,
  VerificationStatus,
} from '@/types/database';

export type AdminRole = AppRole;

export type AdminSection =
  | 'users'
  | 'verifications'
  | 'rides'
  | 'rideRequests'
  | 'reports'
  | 'ratingReviews'
  | 'safetyEvents'
  | 'auditLog'
  | 'pilot'
  | 'invitations'
  | 'metrics'
  | 'analytics';

export const ADMIN_SECTIONS: { key: AdminSection; label: string }[] = [
  { key: 'users', label: 'Users' },
  { key: 'invitations', label: 'Invitations' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'metrics', label: 'Metrics' },
  { key: 'pilot', label: 'Pilot' },
  { key: 'verifications', label: 'Verifications' },
  { key: 'rides', label: 'Rides' },
  { key: 'rideRequests', label: 'Ride requests' },
  { key: 'reports', label: 'Reports' },
  { key: 'ratingReviews', label: 'Rating reviews' },
  { key: 'safetyEvents', label: 'Safety events' },
  { key: 'auditLog', label: 'Audit log' },
];

/**
 * Staff view of a user. Deliberately excludes every KYC internal:
 * provider session ids, provider result refs, review notes, government docs.
 * Contact fields (email/phone) are omitted by default — use
 * adminGetUserDetails() when explicitly needed for moderation.
 */
export type AdminUser = {
  userId: string;
  fullName: string | null;
  roleHint: RoleHint | null;
  accountStatus: AccountStatus;
  verificationStatus: VerificationStatus;
  driverVerificationComplete: boolean;
  role: AdminRole;
};

export type AdminRide = {
  rideId: string;
  driverId: string;
  driverName: string | null;
  startLabel: string;
  endLabel: string;
  departureTime: string;
  seatsAvailable: number;
  pricePerKm: number | null;
  isFree: boolean;
  status: RideStatus;
  acceptedCount: number;
  createdAt: string;
};

export type AdminRideRequest = {
  requestId: string;
  rideId: string;
  riderId: string;
  riderName: string | null;
  driverName: string | null;
  route: string;
  status: RideRequestStatus;
  createdAt: string;
};

export type AdminReport = {
  reportId: string;
  reporterName: string | null;
  reportedUserName: string | null;
  rideId: string | null;
  reason: string;
  details: string | null;
  status: 'open' | 'dismissed' | 'actioned';
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
};

export type AdminRatingReport = {
  reportId: string;
  ratingId: string;
  reporterName: string | null;
  rateeName: string | null;
  score: number;
  comment: string | null;
  reason: string;
  status: string;
  resolvedAt: string | null;
  createdAt: string;
};

export type AdminSafetyEvent = {
  eventId: string;
  userName: string | null;
  eventType: SafetyEventType;
  rideId: string | null;
  targetUserName: string | null;
  metadata: Json;
  reviewedAt: string | null;
  reviewedByName: string | null;
  reviewNotes: string | null;
  createdAt: string;
};

export type AdminAuditLogEntry = {
  logId: string;
  actorName: string | null;
  action: string;
  targetType: string;
  targetId: string;
  changes: Json;
  reason: string | null;
  createdAt: string;
};

export type AdminDriverVerificationItem = {
  userId: string;
  fullName: string | null;
  email: string | null;
  verificationType: DriverVerificationType; // 'driving_license' | 'vehicle' | 'insurance' | 'background_check'
  status: VerificationStatus; // 'unverified' | 'pending' | 'verified' | 'rejected' | 'expired'
  isDevMock: boolean;
  notes: string | null;
  documentUrl: string | null;
  documentUrlBack?: string | null;
  metadata?: Record<string, unknown>;
  verifiedAt: string | null;
  expiresAt: string | null;
};

export function adminRoleLabel(role: AdminRole): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'moderator':
      return 'Moderator';
    default:
      return 'User';
  }
}

export function adminSectionLabel(section: AdminSection): string {
  return ADMIN_SECTIONS.find((s) => s.key === section)?.label ?? section;
}
