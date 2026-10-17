import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import { supabase } from '@/lib/supabase';
import {
  fetchDriverVerificationComplete,
  fetchDriverVerificationItems,
  fetchDriverVerificationRequired,
  fetchOwnVerificationStatus,
  rpcDevMarkDriverVerification,
  rpcSubmitDriverVerification,
} from '@/services/verification/db';
import { getVerificationProvider } from '@/services/verification/index';
import type {
  AdminReviewDecision,
  DriverVerificationItemType,
  DriverVerificationState,
  IdentityVerificationState,
  PendingVerificationReview,
  SubmitDriverVerificationPayload,
  VerificationStatus,
} from '@/types/verification';
import { DRIVER_VERIFICATION_ITEM_TYPES } from '@/types/verification';

export function useVerificationStatus() {
  const { session } = useAuth();

  return useQuery({
    queryKey: [...QUERY_KEYS.session, 'verification', session?.user.id ?? 'anon'],
    queryFn: fetchOwnVerificationStatus,
    enabled: Boolean(session?.user.id),
    staleTime: 30_000,
  });
}

export function useStartVerification() {
  const queryClient = useQueryClient();
  const provider = getVerificationProvider('manual');

  return useMutation({
    mutationFn: () => provider.startVerification(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.session });
    },
  });
}

export function useIsPilotAdmin() {
  const { session } = useAuth();

  return useQuery({
    queryKey: [...QUERY_KEYS.session, 'pilot-admin', session?.user.id ?? 'anon'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('user_role');
      if (error) {
        throw error;
      }
      return data === 'admin';
    },
    enabled: Boolean(session?.user.id),
    staleTime: 60_000,
  });
}

export function usePendingVerifications(enabled: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEYS.session, 'pending-verifications'],
    queryFn: async (): Promise<PendingVerificationReview[]> => {
      const { data, error } = await supabase.rpc('admin_list_pending_verifications');
      if (error) {
        throw error;
      }

      return (data ?? []).map((row: Record<string, string | null>) => ({
        verificationId: row.verification_id as string,
        userId: row.user_id as string,
        fullName: row.full_name ?? null,
        email: row.email ?? null,
        provider: row.provider as PendingVerificationReview['provider'],
        submittedAt: row.submitted_at as string,
        expiresAt: row.expires_at ?? null,
      }));
    },
    enabled,
    staleTime: 10_000,
  });
}

export function useAdminReviewVerification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      verificationId,
      decision,
      notes,
    }: {
      verificationId: string;
      decision: AdminReviewDecision;
      notes?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_review_verification', {
        p_verification_id: verificationId,
        p_decision: decision,
        p_review_notes: notes ?? null,
      });

      if (error) {
        throw error;
      }

      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.session });
    },
  });
}

export type { IdentityVerificationState };

export function useDriverVerification() {
  const { session } = useAuth();

  return useQuery({
    queryKey: QUERY_KEYS.driverVerification(session?.user.id ?? 'anon'),
    queryFn: async (): Promise<DriverVerificationState> => {
      const [required, complete, rows] = await Promise.all([
        fetchDriverVerificationRequired(),
        fetchDriverVerificationComplete(),
        fetchDriverVerificationItems(),
      ]);

      const items: DriverVerificationState['items'] = DRIVER_VERIFICATION_ITEM_TYPES.map((type) => {
        const row = rows.find((r) => r.verification_type === type);
        if (!row) {
          return {
            type,
            status: 'not_started',
            provider: null,
            isDevMock: false,
            documentUrl: null,
            documentUrlBack: null,
            metadata: undefined,
            notes: null,
            verifiedAt: null,
            expiresAt: null,
          };
        }
        return {
          type,
          status: row.status,
          provider: row.provider,
          isDevMock: row.is_dev_mock,
          documentUrl: row.document_url ?? null,
          documentUrlBack: row.document_url_back ?? null,
          metadata: row.metadata ?? undefined,
          notes: row.notes,
          verifiedAt: row.verified_at,
          expiresAt: row.expires_at,
        };
      });

      return { required, complete, items };
    },
    enabled: Boolean(session?.user.id),
    staleTime: 30_000,
  });
}

export function useSubmitDriverVerification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SubmitDriverVerificationPayload) => rpcSubmitDriverVerification(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.session });
      void queryClient.invalidateQueries({ queryKey: ['driver-verifications'] });
      void queryClient.invalidateQueries({ queryKey: ['verification', 'driver'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'driver-verifications'] });
    },
  });
}

export function useDevMarkDriverVerification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      verificationType,
      status,
    }: {
      verificationType: DriverVerificationItemType;
      status: VerificationStatus | 'unverified';
    }) => rpcDevMarkDriverVerification(verificationType, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.session });
      void queryClient.invalidateQueries({ queryKey: ['verification', 'driver'] });
    },
  });
}
