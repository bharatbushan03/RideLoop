import { supabase } from '@/lib/supabase';
import type {
  DriverVerificationItemType,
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

export type DbDriverVerificationItemRow = {
  verification_type: DriverVerificationItemType;
  status: VerificationStatus;
  provider: VerificationProvider;
  provider_session_id: string | null;
  is_dev_mock: boolean;
  notes: string | null;
  verified_at: string | null;
  expires_at: string | null;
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

export async function fetchDriverVerificationRequired(): Promise<boolean> {
  const { data, error } = await supabase.rpc('driver_verification_required');
  if (error) {
    throw error;
  }
  return Boolean(data);
}

export async function fetchDriverVerificationComplete(): Promise<boolean> {
  const { data, error } = await supabase.rpc('driver_verification_complete');
  if (error) {
    throw error;
  }
  return Boolean(data);
}

export async function fetchDriverVerificationItems(): Promise<DbDriverVerificationItemRow[]> {
  const { data, error } = await supabase.rpc('get_driver_verification_items');
  if (error) {
    throw error;
  }
  return (data ?? []) as DbDriverVerificationItemRow[];
}

export async function rpcDevMarkDriverVerification(
  verificationType: DriverVerificationItemType,
  status: VerificationStatus | 'unverified',
): Promise<void> {
  const { error } = await supabase.rpc('dev_mark_driver_verification', {
    p_verification_type: verificationType,
    p_status: status,
  });
  if (error) {
    throw error;
  }
}
