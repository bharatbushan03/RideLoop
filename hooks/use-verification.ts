import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import { supabase } from '@/lib/supabase';
import { fetchOwnVerificationStatus } from '@/services/verification/db';
import { getVerificationProvider } from '@/services/verification/index';
import type {
  AdminReviewDecision,
  IdentityVerificationState,
  PendingVerificationReview,
} from '@/types/verification';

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
      const { data, error } = await supabase
        .from('pilot_admins')
        .select('user_id')
        .eq('user_id', session!.user.id)
        .maybeSingle();

      if (error) {
        throw error;
      }

      return Boolean(data);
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
