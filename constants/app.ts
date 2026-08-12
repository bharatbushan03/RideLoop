export const APP_NAME = 'RideLoop';
export const APP_TAGLINE = 'Share the seats you already have.';

export const PILOT_COPY = {
  badge: 'Closed pilot',
  welcomeTitle: 'Carpools for routes you already drive',
  welcomeBody:
    'RideLoop matches drivers with spare seats to riders headed the same way — invite-only for this pilot.',
  matchingComingSoon: 'Route matching is next. This build ships the app shell and foundations.',
} as const;

export const QUERY_KEYS = {
  session: ['session'] as const,
  profile: (userId: string) => ['profile', userId] as const,
  rides: {
    search: (filters: { destination?: string; departureFrom?: string }) =>
      ['rides', 'search', filters] as const,
    upcoming: (userId: string) => ['rides', 'upcoming', userId] as const,
    driving: (userId: string) => ['rides', 'driving', userId] as const,
    requested: (userId: string) => ['rides', 'requested', userId] as const,
  },
  routeEstimate: (startId: string, endId: string) =>
    ['route-estimate', startId, endId] as const,
} as const;

export const SECURE_STORAGE_KEYS = {
  authSession: 'rideloop.auth.session',
  onboardingComplete: 'rideloop.onboarding.complete',
} as const;
