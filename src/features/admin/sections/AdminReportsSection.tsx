import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminReports, useAdminResolveReport } from '@/hooks/use-admin';
import { AdminReasonAction, errorText, rowBadge } from '@/features/admin/shared';
import type { AdminReport } from '@/types/admin';

export function AdminReportsSection() {
  const { data: reports, isLoading, isError, error, refetch } = useAdminReports();
  const resolve = useAdminResolveReport();

  if (isLoading) {
    return <LoadingState message="Loading reports…" />;
  }

  if (isError) {
    return (
      <ErrorState
        message={
          error instanceof Error
            ? error.message
            : 'Could not load reports. Check your connection and try again.'
        }
        onRetry={() => refetch()}
      />
    );
  }

  if (!reports?.length) {
    return <EmptyState title="No reports" description="No user reports exist yet." />;
  }

  return (
    <View style={styles.container}>
      {reports.map((report) => (
        <AdminReportCard
          key={report.reportId}
          report={report}
          pendingStatus={
            resolve.isPending && resolve.variables?.reportId === report.reportId
              ? resolve.variables.status
              : null
          }
          onResolve={(status, reason) =>
            resolve.mutateAsync({ reportId: report.reportId, status, reason })
          }
        />
      ))}
    </View>
  );
}

type AdminReportCardProps = {
  report: AdminReport;
  pendingStatus: 'dismissed' | 'actioned' | null;
  onResolve: (status: 'dismissed' | 'actioned', reason: string) => Promise<unknown>;
};

function AdminReportCard({ report, pendingStatus, onResolve }: AdminReportCardProps) {
  const [actionError, setActionError] = useState<string | null>(null);

  const run = (status: 'dismissed' | 'actioned') => (reason: string) => {
    setActionError(null);
    const confirm =
      status === 'actioned'
        ? {
            title: 'Take action on this report?',
            message: 'Action taken is recorded in the audit log.',
            confirm: 'Take action',
            style: 'destructive' as const,
          }
        : {
            title: 'Dismiss this report?',
            message: 'The report will be closed as dismissed.',
            confirm: 'Dismiss',
            style: 'default' as const,
          };

    Alert.alert(confirm.title, confirm.message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: confirm.confirm,
        style: confirm.style,
        onPress: () => {
          onResolve(status, reason).catch((err: unknown) => setActionError(errorText(err)));
        },
      },
    ]);
  };

  return (
    <Card
      title={`${report.reporterName ?? 'Reporter'} → ${report.reportedUserName ?? 'Reported user'}`}
      subtitle={`${report.reason} · ${new Date(report.createdAt).toLocaleString()}`}
    >
      {report.details ? <Text style={styles.details}>{report.details}</Text> : null}
      {report.rideId ? <Text style={styles.meta}>Ride: {report.rideId}</Text> : null}

      <View style={styles.badges}>
        {rowBadge(
          report.status === 'open'
            ? 'warning'
            : report.status === 'actioned'
              ? 'success'
              : 'neutral',
          report.status,
        )}
        {report.resolvedByName ? (
          <Text style={styles.meta}>
            resolved by {report.resolvedByName} at{' '}
            {new Date(report.resolvedAt ?? '').toLocaleString()}
          </Text>
        ) : null}
      </View>

      {report.status === 'open' ? (
        <View style={styles.actions}>
          <AdminReasonAction
            label="Dismiss"
            variant="secondary"
            reasonPlaceholder="Reason (optional)"
            loading={pendingStatus === 'dismissed'}
            onSubmit={run('dismissed')}
          />
          <AdminReasonAction
            label="Take action"
            variant="danger"
            reasonPlaceholder="Action taken (optional)"
            loading={pendingStatus === 'actioned'}
            onSubmit={run('actioned')}
          />
        </View>
      ) : null}

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  details: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
    marginTop: spacing.sm,
  },
});
