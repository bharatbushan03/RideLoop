import { supabase } from '@/lib/supabase';
import type {
  IdentityVerificationState,
  VerificationProvider,
  VerificationStatus,
} from '@/types/verification';

type DbVerificationRow = {
  verification_id: string;
  status: VerificationStatus;
  provider: VerificationProvider;
  submitted_at: string;
  reviewed_at: string | null;
  expires_at: string | null;
  is_government_id_verified: boolean;
};

export function mapVerificationRow(row: DbVerificationRow | null): IdentityVerificationState {
  if (!row) {
    return {
      verificationId: null,
      status: 'unverified',
      provider: null,
      submittedAt: null,
      reviewedAt: null,
      expiresAt: null,
      isGovernmentIdVerified: false,
    };
  }

  return {
    verificationId: row.verification_id,
    status: row.status,
    provider: row.provider,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
    expiresAt: row.expires_at,
    isGovernmentIdVerified: row.is_government_id_verified,
  };
}

export async function fetchOwnVerificationStatus(): Promise<IdentityVerificationState> {
  const { data, error } = await supabase.rpc('get_own_verification_status');

  if (error) {
    throw error;
  }

  const row = Array.isArray(data) ? (data[0] as DbVerificationRow | undefined) : undefined;
  return mapVerificationRow(row ?? null);
}

export async function rpcStartVerification(
  provider: VerificationProvider = 'manual',
): Promise<{ id: string; status: VerificationStatus }> {
  const { data, error } = await supabase.rpc('start_identity_verification', {
    p_provider: provider,
  });

  if (error) {
    throw error;
  }

  const row = data as { id: string; status: VerificationStatus };
  return { id: row.id, status: row.status };
}
