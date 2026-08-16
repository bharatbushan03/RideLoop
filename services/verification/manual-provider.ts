import { fetchOwnVerificationStatus, rpcStartVerification } from '@/services/verification/db';
import type {
  IdentityVerificationProvider,
  VerificationCallbackPayload,
} from '@/services/verification/types';
import type { IdentityVerificationState, StartVerificationResult } from '@/types/verification';

/**
 * Closed-pilot manual verification provider.
 * Creates a pending record for pilot admin review — does NOT perform KYC.
 */
export class ManualVerificationProvider implements IdentityVerificationProvider {
  readonly name = 'manual' as const;

  async startVerification(): Promise<StartVerificationResult> {
    try {
      const row = await rpcStartVerification('manual');
      return { ok: true, verificationId: row.id, status: row.status };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not start verification.';
      return { ok: false, message };
    }
  }

  async getVerificationStatus(_sessionId: string): Promise<IdentityVerificationState | null> {
    return fetchOwnVerificationStatus();
  }

  async handleVerificationCallback(
    _payload: VerificationCallbackPayload,
  ): Promise<IdentityVerificationState | null> {
    // Manual pilot flow uses admin_review_verification RPC, not webhooks.
    return fetchOwnVerificationStatus();
  }
}

export const manualVerificationProvider = new ManualVerificationProvider();
