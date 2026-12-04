import type { RideSearchFilters } from '@/types/rides';

export const APP_NAME = 'GreenCommute';
export const APP_CATEGORY = 'CarPooling';
export const APP_TAGLINE = 'Share the seats you already have.';

export const PILOT_COPY = {
  badge: 'Closed pilot',
  welcomeTitle: 'Carpools for routes you already drive',
  welcomeBody:
    'GreenCommute matches drivers with spare seats to riders headed the same way — invite-only for this pilot.',
  matchingComingSoon: 'Route matching considers pickup, destination, timing, and direction.',
} as const;

export const QUERY_KEYS = {
  session: ['session'] as const,
  profile: (userId: string) => ['profile', userId] as const,
  rides: {
    search: (
      filters: RideSearchFilters,
      direction?: 'to_miet' | 'from_miet',
      organizationId?: string,
    ) => ['rides', 'search', filters, direction ?? null, organizationId ?? null] as const,
    upcoming: (userId: string) => ['rides', 'upcoming', userId] as const,
    driving: (userId: string) => ['rides', 'driving', userId] as const,
    drivingItems: (userId: string) => ['rides', 'driving-items', userId] as const,
    requested: (userId: string) => ['rides', 'requested', userId] as const,
    driverRequests: (userId: string) => ['rides', 'driver-requests', userId] as const,
  },
  notifications: {
    inbox: (userId: string) => ['notifications', userId] as const,
    preferences: (userId: string) => ['notifications', 'preferences', userId] as const,
    pushStatus: (scope: string) => ['notifications', 'push-status', scope] as const,
  },
  ratings: {
    sent: (userId: string) => ['ratings', 'sent', userId] as const,
    received: (userId: string) => ['ratings', 'received', userId] as const,
  },
  driverVerification: (userId: string) => ['verification', 'driver', userId] as const,
  admin: {
    role: (userId: string) => ['admin', 'role', userId] as const,
    users: ['admin', 'users'] as const,
    rides: ['admin', 'rides'] as const,
    rideRequests: ['admin', 'ride-requests'] as const,
    reports: ['admin', 'reports'] as const,
    ratingReports: ['admin', 'rating-reports'] as const,
    safetyEvents: ['admin', 'safety-events'] as const,
    auditLog: ['admin', 'audit-log'] as const,
    driverVerifications: ['admin', 'driver-verifications'] as const,
    pilotMode: ['admin', 'pilot-mode'] as const,
    pilotAllowlist: ['admin', 'pilot-allowlist'] as const,
    pilotConfig: ['admin', 'pilot-config'] as const,
  },
  safety: {
    contacts: (userId: string) => ['safety', 'contacts', userId] as const,
    blocks: (userId: string) => ['safety', 'blocks', userId] as const,
    vehicle: (rideId: string) => ['safety', 'vehicle', rideId] as const,
  },
  routeEstimate: (startId: string, endId: string) => ['route-estimate', startId, endId] as const,
  routeGeometry: (startId: string, endId: string) => ['route-geometry', startId, endId] as const,
} as const;

export const SECURE_STORAGE_KEYS = {
  authSession: 'greencommute.auth.session',
  onboardingComplete: 'greencommute.onboarding.complete',
} as const;
