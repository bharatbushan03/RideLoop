import type { RoleHint } from '@/types/database';

export type PilotMode = 'allowlist' | 'open' | 'closed';

export type PilotFlagKey =
  | 'REQUIRE_ID_VERIFICATION'
  | 'REQUIRE_DRIVER_VERIFICATION'
  | 'REQUIRE_VEHICLE_VERIFICATION'
  | 'REQUIRE_INSURANCE_VERIFICATION'
  | 'ENABLE_PAYMENTS'
  | 'ENABLE_CHAT'
  | 'ENABLE_PUBLIC_SIGNUP';

export type PilotConfigFlag = {
  key: PilotFlagKey;
  value: boolean;
};

export type PilotInvitationStatus = 'pending' | 'used' | 'revoked' | 'expired';

export type PilotInvitation = {
  invitationId: string;
  code: string;
  email: string | null;
  phone: string | null;
  roleHint: RoleHint;
  cohort: string | null;
  status: PilotInvitationStatus;
  maxUses: number;
  uses: number;
  createdByName: string | null;
  createdAt: string;
  expiresAt: string | null;
  usedByUserId: string | null;
  usedByName: string | null;
  usedAt: string | null;
  revokedAt: string | null;
};

export type PilotMetrics = {
  pilotMode: PilotMode;
  users: {
    total: number;
    invited: number;
    active: number;
    suspended: number;
    banned: number;
    admins: number;
    drivers: number;
    riders: number;
    joinedLast7d: number;
    signedInLast7d: number;
  };
  rides: {
    total: number;
    active: number;
    completed: number;
    cancelled: number;
    publishedLast7d: number;
  };
  rideRequests: {
    total: number;
    pending: number;
    accepted: number;
    rejected: number;
    cancelled: number;
    last7d: number;
  };
  verifications: {
    identityPending: number;
    identityVerified: number;
    driverItemsPending: number;
    driverItemsVerified: number;
  };
  invitations: {
    total: number;
    pending: number;
    used: number;
    revoked: number;
    expired: number;
  };
};
