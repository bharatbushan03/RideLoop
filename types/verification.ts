export type VerificationStatus =
  | 'unverified'
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'expired';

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
  | { ok: true; verificationId: string; status: VerificationStatus }
  | { ok: false; message: string };

export type AdminReviewDecision = 'verified' | 'rejected' | 'expired';
