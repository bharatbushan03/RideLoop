export const routes = {
  // Auth routes
  welcome: 'Welcome' as const,
  signIn: 'SignIn' as const,
  enterOtp: 'EnterOtp' as const,
  createProfile: 'CreateProfile' as const,

  // Tab routes
  tabs: 'Main' as const,
  home: 'Home' as const,
  findRide: 'Find' as const,
  offerRide: 'Offer' as const,
  myRides: 'MyRides' as const,
  profile: 'Profile' as const,
  /** @deprecated Use routes.profile */
  account: 'Account' as const,
  verification: 'Verification' as const,
  adminReview: 'AdminReview' as const,
} as const;

export type RouteNames = (typeof routes)[keyof typeof routes];
