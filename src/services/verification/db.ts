import { supabase } from '@/lib/supabase';
import type {
  DriverVerificationItemType,
  DriverVerificationMetadata,
  SubmitDriverVerificationPayload,
  VerificationProvider,
  VerificationStatus,
} from '@/types/verification';

export type DbDriverVerificationItemRow = {
  verification_type: DriverVerificationItemType;
  status: VerificationStatus;
  provider: VerificationProvider;
  provider_session_id: string | null;
  is_dev_mock: boolean;
  document_url?: string | null;
  document_url_back?: string | null;
  metadata?: DriverVerificationMetadata | null;
  notes: string | null;
  verified_at: string | null;
  expires_at: string | null;
};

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

export async function rpcSubmitDriverVerification(
  payload: SubmitDriverVerificationPayload,
): Promise<void> {
  const { error } = await (supabase.rpc as any)('submit_driver_verification', {
    p_verification_type: payload.verificationType,
    p_document_url: payload.documentUrl ?? null,
    p_document_url_back: payload.documentUrlBack ?? null,
    p_metadata: payload.metadata ?? {},
    p_notes: payload.notes ?? null,
  });

  if (!error) {
    return;
  }
  throw error;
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
