import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import {
  fetchDriverVerificationComplete,
  fetchDriverVerificationItems,
  fetchDriverVerificationRequired,
  rpcDevMarkDriverVerification,
  rpcSubmitDriverVerification,
} from '@/services/verification/db';
import type {
  DriverVerificationItemType,
  DriverVerificationState,
  SubmitDriverVerificationPayload,
  VerificationStatus,
} from '@/types/verification';
import { DRIVER_VERIFICATION_ITEM_TYPES } from '@/types/verification';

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
