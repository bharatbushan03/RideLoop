import type {
  IdentityVerificationState,
  StartVerificationResult,
  VerificationProvider,
  VerificationStatus,
} from '@/types/verification';

/** Opaque callback payload from an external KYC provider webhook/SDK. */
export type VerificationCallbackPayload = {
  provider: VerificationProvider;
  providerSessionId: string;
  decision: VerificationStatus;
  providerResultRef?: string | null;
};

/**
 * Replaceable identity verification provider contract.
 * Production KYC vendors plug in behind this interface.
 */
export interface IdentityVerificationProvider {
  readonly name: VerificationProvider;

  /** Begin a verification session for the signed-in user. */
  startVerification(): Promise<StartVerificationResult>;

  /** Poll or fetch current verification status for a session. */
  getVerificationStatus(sessionId: string): Promise<IdentityVerificationState | null>;

  /** Process an external provider callback (webhook/SDK result). */
  handleVerificationCallback(
    payload: VerificationCallbackPayload,
  ): Promise<IdentityVerificationState | null>;
}
