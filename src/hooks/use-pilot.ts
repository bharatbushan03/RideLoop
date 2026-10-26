import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import {
  approveUser,
  generateInvitation,
  getPilotConfigFlags,
  getPilotMetrics,
  getPilotMode,
  isUserPilotAllowed,
  listInvitations,
  redeemInvitation,
  revokeInvitation,
  type GenerateInvitationInput,
} from '@/services/pilot/db';

export const PILOT_QUERY_KEYS = {
  configFlags: ['pilot', 'config-flags'] as const,
  mode: ['pilot', 'mode'] as const,
  access: (userId: string) => ['pilot', 'access', userId] as const,
  invitations: ['pilot', 'invitations'] as const,
  metrics: ['pilot', 'metrics'] as const,
} as const;

/** All pilot feature flags (fail-closed defaults applied server-side). */
export function usePilotConfigFlags() {
  return useQuery({
    queryKey: PILOT_QUERY_KEYS.configFlags,
    queryFn: getPilotConfigFlags,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

/** Current pilot mode ('allowlist' | 'open' | 'closed'). */
export function usePilotMode() {
  const { data, isSuccess } = useQuery({
    queryKey: PILOT_QUERY_KEYS.mode,
    queryFn: getPilotMode,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  if (isSuccess && data) {
    return data;
  }
  return 'closed' as const;
}

/**
 * Server-validated pilot membership for the signed-in user. Fail-closed: any
 * loading/error state reports no access — the app never trusts client state.
 */
export function usePilotAccess(userId?: string) {
  const { session, pilotAccess } = useAuth();
  const targetId = userId ?? session?.user.id ?? '';

  const query = useQuery({
    queryKey: PILOT_QUERY_KEYS.access(targetId),
    queryFn: () => isUserPilotAllowed(targetId),
    enabled: Boolean(targetId),
    initialData: pilotAccess ?? undefined,
    initialDataUpdatedAt: pilotAccess == null ? undefined : Date.now(),
    staleTime: 30_000,
    // Re-check on focus so freshly approved users get in without a restart.
    refetchOnWindowFocus: true,
  });

  return {
    isPilot: query.data === true,
    isPending: !query.data && (query.isFetching || query.isPending),
    isSuccess: query.isSuccess,
    isError: query.isError,
    refetch: query.refetch,
  };
}

/** Redeem an invitation code for the signed-in user. */
export function useRedeemInvitation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (code: string) => redeemInvitation(code),
    onSuccess: () => {
      if (session?.user.id) {
        void queryClient.invalidateQueries({ queryKey: PILOT_QUERY_KEYS.access(session.user.id) });
      }
    },
  });
}

// ---------------------------------------------------------------------------
// Admin-only
// ---------------------------------------------------------------------------

export function useAdminInvitations() {
  return useQuery({
    queryKey: PILOT_QUERY_KEYS.invitations,
    queryFn: listInvitations,
    staleTime: 15_000,
  });
}

export function useAdminGenerateInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: GenerateInvitationInput) => generateInvitation(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PILOT_QUERY_KEYS.invitations });
      void queryClient.invalidateQueries({ queryKey: PILOT_QUERY_KEYS.metrics });
    },
  });
}

export function useAdminRevokeInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ invitationId, reason }: { invitationId: string; reason: string }) =>
      revokeInvitation(invitationId, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PILOT_QUERY_KEYS.invitations });
      void queryClient.invalidateQueries({ queryKey: PILOT_QUERY_KEYS.metrics });
    },
  });
}

export function useAdminApproveUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      approveUser(userId, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.admin.users });
      void queryClient.invalidateQueries({ queryKey: PILOT_QUERY_KEYS.metrics });
    },
  });
}

export function useAdminPilotMetrics() {
  return useQuery({
    queryKey: PILOT_QUERY_KEYS.metrics,
    queryFn: getPilotMetrics,
    staleTime: 30_000,
  });
}
