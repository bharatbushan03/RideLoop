export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected' | 'expired';

export type VerificationProvider = 'manual' | 'hyperverge' | 'onfido' | 'regional';

/** Safe client-facing verification state — never implies KYC unless backend says verified. */
export type IdentityVerificationState = {
  verificationId: string | null;
  status: VerificationStatus;
  provider: VerificationProvider | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  expiresAt: string | null;
  /** True ONLY when status === verified and set by backend review/callback. */
  isGovernmentIdVerified: boolean;
};

export type PendingVerificationReview = {
  verificationId: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  provider: VerificationProvider;
  submittedAt: string;
  expiresAt: string | null;
};

export type StartVerificationResult =
  { ok: true; verificationId: string; status: VerificationStatus } | { ok: false; message: string };

export type AdminReviewDecision = 'verified' | 'rejected' | 'expired';

export type DriverVerificationItemType =
  'driving_license' | 'vehicle' | 'insurance' | 'background_check';

export const DRIVER_VERIFICATION_ITEM_TYPES: DriverVerificationItemType[] = [
  'driving_license',
  'vehicle',
  'insurance',
  'background_check',
];

/** Item status as shown to the user. Missing DB row = Not Started. */
export type DriverVerificationItemStatus = 'not_started' | VerificationStatus;

export type DrivingLicenseMetadata = {
  licenseNumber: string;
  issuingState?: string;
  expiryDate?: string;
  fullName?: string;
};

export type VehicleMetadata = {
  make: string;
  model: string;
  year?: string;
  color: string;
  plateNumber: string;
  seats?: number;
};

export type InsuranceMetadata = {
  provider: string;
  policyNumber: string;
  expiryDate: string;
};

export type BackgroundCheckMetadata = {
  fullName: string;
  hasValidLicense: boolean;
  hasCleanRecord: boolean;
  agreedToTerms: boolean;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
};

export type DriverVerificationMetadata =
  | DrivingLicenseMetadata
  | VehicleMetadata
  | InsuranceMetadata
  | BackgroundCheckMetadata
  | Record<string, unknown>;

export type DriverVerificationItem = {
  type: DriverVerificationItemType;
  status: DriverVerificationItemStatus;
  provider: VerificationProvider | null;
  /** True for DEVELOPMENT ONLY mock/manual records — never real verification. */
  isDevMock: boolean;
  documentUrl?: string | null;
  documentUrlBack?: string | null;
  metadata?: DriverVerificationMetadata;
  notes: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
};

export type DriverVerificationState = {
  /** Pilot policy: is driver verification required to publish rides? */
  required: boolean;
  /** Identity verified AND all four items verified (backend-computed). */
  complete: boolean;
  items: DriverVerificationItem[];
};

export type DriverVerificationActionResult = { ok: true } | { ok: false; message: string };

export type SubmitDriverVerificationPayload = {
  verificationType: DriverVerificationItemType;
  documentUrl?: string | null;
  documentUrlBack?: string | null;
  metadata?: DriverVerificationMetadata;
  notes?: string | null;
};
