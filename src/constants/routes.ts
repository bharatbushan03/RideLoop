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
  editProfile: 'EditProfile' as const,

  // Offer-a-ride flow (root stack screens)
  ridePreview: 'RidePreview' as const,
  rideSuccess: 'RideSuccess' as const,
  editRide: 'EditRide' as const,

  // Request-a-seat flow (root stack screen)
  requestSeat: 'RequestSeat' as const,

  // Find-a-ride results (root stack screen)
  searchResults: 'SearchResults' as const,

  // Rating flow (root stack screen)
  rateRide: 'RateRide' as const,

  // Safety Center (root stack screen)
  safetyCenter: 'SafetyCenter' as const,

  // Driver verification (root stack screen)
  driverVerification: 'DriverVerification' as const,

  // Driver documents upload (root stack screen)
  driverDocuments: 'DriverDocuments' as const,

  // Admin dashboard (root stack screen)
  adminDashboard: 'AdminDashboard' as const,

  // Active ride deep link / live navigation
  activeRide: 'ActiveRide' as const,

  // Notifications inbox (root stack screen)
  notifications: 'Notifications' as const,
} as const;

export type RouteNames = (typeof routes)[keyof typeof routes];
