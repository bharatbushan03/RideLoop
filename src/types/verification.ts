export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected' | 'expired';

export type VerificationProvider = 'manual';

export type DriverVerificationItemType = 'vehicle' | 'insurance';

export const DRIVER_VERIFICATION_ITEM_TYPES: DriverVerificationItemType[] = [
  'vehicle',
  'insurance',
];

/** Item status as shown to the user. Missing DB row = Not Started. */
export type DriverVerificationItemStatus = 'not_started' | VerificationStatus;

export type VehicleMetadata = {
  make: string;
  model: string;
  year?: string;
  color: string;
  plateNumber: string;
  seats?: number;
  category?: '2_wheeler' | '4_wheeler';
};

export type InsuranceMetadata = {
  provider: string;
  policyNumber: string;
  expiryDate: string;
};

export type DriverVerificationMetadata =
  VehicleMetadata | InsuranceMetadata | Record<string, unknown>;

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
  /** Whether admin-approved offer-a-ride documents are required to publish rides. */
  required: boolean;
  /** Vehicle/RC and insurance documents are both verified and current. */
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
