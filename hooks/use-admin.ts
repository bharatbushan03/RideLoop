import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import {
  fetchAdminAuditLog,
  fetchAdminDriverVerifications,
  fetchAdminRatingReports,
  fetchAdminReports,
  fetchAdminRideRequests,
  fetchAdminRides,
  fetchAdminSafetyEvents,
  fetchAdminUsers,
  fetchMyRole,
  rpcAdminAcknowledgeSafetyEvent,
  rpcAdminDeactivateRide,
  rpcAdminReactivateUser,
  rpcAdminResolveRatingReport,
  rpcAdminResolveReport,
  rpcAdminSetDriverVerification,
  rpcAdminSetUserRole,
  rpcAdminSuspendUser,
} from '@/services/admin/db';
import type { AdminRole } from '@/types/admin';
import type { AppRole } from '@/types/database';
import type { DriverVerificationItemType, VerificationStatus } from '@/types/verification';

const ADMIN_QUERY_KEYS = [
  QUERY_KEYS.admin.users,
  QUERY_KEYS.admin.rides,
  QUERY_KEYS.admin.rideRequests,
  QUERY_KEYS.admin.reports,
  QUERY_KEYS.admin.ratingReports,
  QUERY_KEYS.admin.safetyEvents,
  QUERY_KEYS.admin.auditLog,
  QUERY_KEYS.admin.driverVerifications,
] as const;

function invalidateAdminData(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of ADMIN_QUERY_KEYS) {
    void queryClient.invalidateQueries({ queryKey: key });
  }
}

export function useAdminRole() {
  const { session } = useAuth();

  return useQuery({
    queryKey: QUERY_KEYS.admin.role(session?.user.id ?? 'anon'),
    queryFn: fetchMyRole,
    enabled: Boolean(session?.user.id),
    staleTime: 60_000,
  });
}

export function useAdminUsers() {
  return useQuery({
    queryKey: QUERY_KEYS.admin.users,
    queryFn: fetchAdminUsers,
    staleTime: 15_000,
  });
}

export function useAdminRides() {
  return useQuery({
    queryKey: QUERY_KEYS.admin.rides,
    queryFn: fetchAdminRides,
    staleTime: 15_000,
  });
}

export function useAdminRideRequests() {
  return useQuery({
    queryKey: QUERY_KEYS.admin.rideRequests,
    queryFn: fetchAdminRideRequests,
    staleTime: 15_000,
  });
}

export function useAdminReports() {
  return useQuery({
    queryKey: QUERY_KEYS.admin.reports,
    queryFn: fetchAdminReports,
    staleTime: 15_000,
  });
}

export function useAdminRatingReports() {
  return useQuery({
    queryKey: QUERY_KEYS.admin.ratingReports,
    queryFn: fetchAdminRatingReports,
    staleTime: 15_000,
  });
}

export function useAdminSafetyEvents() {
  return useQuery({
    queryKey: QUERY_KEYS.admin.safetyEvents,
    queryFn: fetchAdminSafetyEvents,
    staleTime: 15_000,
  });
}

export function useAdminAuditLog() {
  return useQuery({
    queryKey: QUERY_KEYS.admin.auditLog,
    queryFn: fetchAdminAuditLog,
    staleTime: 15_000,
  });
}

export function useAdminDriverVerifications(enabled: boolean) {
  return useQuery({
    queryKey: QUERY_KEYS.admin.driverVerifications,
    queryFn: fetchAdminDriverVerifications,
    enabled,
    staleTime: 15_000,
  });
}

export function useAdminSetUserRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: AppRole }) =>
      rpcAdminSetUserRole(userId, role),
    onSuccess: () => invalidateAdminData(queryClient),
  });
}

export function useAdminSuspendUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      rpcAdminSuspendUser(userId, reason),
    onSuccess: () => invalidateAdminData(queryClient),
  });
}

export function useAdminReactivateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      rpcAdminReactivateUser(userId, reason),
    onSuccess: () => invalidateAdminData(queryClient),
  });
}

export function useAdminDeactivateRide() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ rideId, reason }: { rideId: string; reason: string }) =>
      rpcAdminDeactivateRide(rideId, reason),
    onSuccess: () => invalidateAdminData(queryClient),
  });
}

export function useAdminResolveReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      reportId,
      status,
      reason,
    }: {
      reportId: string;
      status: 'dismissed' | 'actioned';
      reason: string;
    }) => rpcAdminResolveReport(reportId, status, reason),
    onSuccess: () => invalidateAdminData(queryClient),
  });
}

export function useAdminResolveRatingReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ reportId, status }: { reportId: string; status: 'dismissed' | 'removed' }) =>
      rpcAdminResolveRatingReport(reportId, status),
    onSuccess: () => invalidateAdminData(queryClient),
  });
}

export function useAdminAcknowledgeSafetyEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ eventId, reason }: { eventId: string; reason: string }) =>
      rpcAdminAcknowledgeSafetyEvent(eventId, reason),
    onSuccess: () => invalidateAdminData(queryClient),
  });
}

export function useAdminSetDriverVerification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      userId,
      verificationType,
      status,
      notes,
    }: {
      userId: string;
      verificationType: DriverVerificationItemType;
      status: VerificationStatus;
      notes: string;
    }) => rpcAdminSetDriverVerification(userId, verificationType, status, notes),
    onSuccess: () => invalidateAdminData(queryClient),
  });
}

export type { AdminRole };
