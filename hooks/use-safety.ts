import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import type { Json } from '@/types/database';
import {
  addEmergencyContact,
  blockUser,
  createSosEvent,
  fetchBlocks,
  fetchEmergencyContacts,
  getEmergencyIntegration,
  logSafetyEvent,
  removeEmergencyContact,
  reportUser,
  revealRideVehicle,
  unblockUser,
  updateEmergencyContact,
  type ReportUserInput,
} from '@/services/safety';
import type { EmergencyContact, SosResult } from '@/types/safety';

export function useEmergencyContacts() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: QUERY_KEYS.safety.contacts(userId ?? 'anon'),
    queryFn: () => fetchEmergencyContacts(userId!),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function useAddEmergencyContact() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: (draft: { fullName: string; phone: string; relationship: string }) =>
      addEmergencyContact(userId!, draft),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.safety.contacts(userId!) });
    },
  });
}

export function useUpdateEmergencyContact() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: (input: {
      contactId: string;
      fullName: string;
      phone: string;
      relationship: string;
    }) => updateEmergencyContact(input.contactId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.safety.contacts(userId!) });
    },
  });
}

export function useRemoveEmergencyContact() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: (contactId: string) => removeEmergencyContact(contactId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.safety.contacts(userId!) });
    },
  });
}

/** The user's own blocks — used to show "Blocked" state and unblock. */
export function useBlocks() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: QUERY_KEYS.safety.blocks(userId ?? 'anon'),
    queryFn: () => fetchBlocks(userId!),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

function invalidateBlockQueries(queryClient: ReturnType<typeof useQueryClient>, userId?: string) {
  if (userId) {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.safety.blocks(userId) });
    void queryClient.invalidateQueries({ queryKey: ['rides', 'search'] });
  }
}

export function useBlockUser() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => blockUser(userId),
    onSuccess: () => invalidateBlockQueries(queryClient, session?.user.id),
  });
}

export function useUnblockUser() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => unblockUser(userId),
    onSuccess: () => invalidateBlockQueries(queryClient, session?.user.id),
  });
}

export function useReportUser() {
  return useMutation({
    mutationFn: (input: ReportUserInput) => reportUser(input),
  });
}

/**
 * The SOS mutation. Server records the audited event, then the currently
 * registered regional integration decides whether anything is dispatched.
 * The result is rendered verbatim — the app never overstates what happened.
 */
export function useSos() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const contactsQuery = useEmergencyContacts();

  return useMutation({
    mutationFn: async ({ rideId }: { rideId: string | null }): Promise<SosResult> => {
      const contacts: EmergencyContact[] = contactsQuery.data ?? [];
      const event = await createSosEvent(rideId);

      const dispatch = await getEmergencyIntegration().dispatch({ contacts });

      if (dispatch.status === 'dispatched') {
        await logSafetyEvent('sos_dispatch_attempted', rideId, {
          channel: dispatch.channel,
          contacts_notified: dispatch.contactsNotified,
          contacts_configured: event.contacts_configured,
        });
      }

      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.safety.contacts(userId!) });

      return {
        eventId: event.event_id,
        contactsConfigured: event.contacts_configured,
        dispatch,
      };
    },
  });
}

/**
 * Fire-and-forget audit helper (e.g. "Safety Center opened", "Trip shared").
 * Failures are swallowed — audit logging must never break the UI.
 */
export function useLogSafetyEvent() {
  return (eventType: string, rideId: string | null, metadata?: Json) => {
    logSafetyEvent(eventType, rideId, metadata).catch(() => {
      // Audit logging is best-effort from the client; the server also
      // records critical events (SOS, blocks, reports, contacts) itself.
    });
  };
}

/** Vehicle details for a ride the user participates in (accepted riders only). */
export function useRideVehicle(rideId: string | null | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.safety.vehicle(rideId ?? 'none'),
    queryFn: () => revealRideVehicle(rideId!),
    enabled: Boolean(rideId),
    staleTime: 60_000,
  });
}
