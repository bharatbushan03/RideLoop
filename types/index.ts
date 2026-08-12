export type {
  Profile,
  PublicProfile,
  Ride,
  RideRequest,
  Rating,
  RoleHint,
  VerificationStatus,
  VerificationProvider,
  AccountStatus,
  RideStatus,
  RideRequestStatus,
  PilotRole,
  ProfileStatus,
  Database,
  Json,
} from '@/types/database';

export type {
  IdentityVerificationState,
  PendingVerificationReview,
  StartVerificationResult,
  AdminReviewDecision,
} from '@/types/verification';

export type { SelectedLocation, RouteEstimate, MapPreviewOptions } from '@/types/location';

export type {
  CreateRideInput,
  RequestedRideItem,
  RideDriverSummary,
  RideListItem,
  RideSearchFilters,
  UpcomingRide,
} from '@/types/rides';

export type UserRolePreference = 'driver' | 'rider' | 'undecided';

export type AppBootstrapState = 'loading' | 'ready' | 'error';

export type PlacePrediction = {
  placeId: string;
  primaryText: string;
  secondaryText: string;
  description: string;
};

export type LatLng = {
  latitude: number;
  longitude: number;
};

export type PlaceDetails = {
  placeId: string;
  name: string;
  formattedAddress: string;
  location: LatLng;
};
