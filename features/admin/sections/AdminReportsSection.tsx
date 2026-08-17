import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminReports, useAdminResolveReport } from '@/hooks/use-admin';
import { AdminReasonAction, errorText, rowBadge } from '@/features/admin/shared';
import type { AdminReport } from '@/types/admin';

export function AdminReportsSection() {
  const { data: reports, isLoading } = useAdminReports();
  const resolve = useAdminResolveReport();

  if (isLoading) {
    return <LoadingState message="Loading reports…" />;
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
          resolveLoading={resolve.isPending}
          error={resolve.isError ? errorText(resolve.error) : null}
          onResolve={(status, reason) =>
            void resolve.mutateAsync({ reportId: report.reportId, status, reason })
          }
        />
      ))}
    </View>
  );
}

type AdminReportCardProps = {
  report: AdminReport;
  resolveLoading: boolean;
  error: string | null;
  onResolve: (status: 'dismissed' | 'actioned', reason: string) => void;
};

function AdminReportCard({ report, resolveLoading, error, onResolve }: AdminReportCardProps) {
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
            loading={resolveLoading}
            onSubmit={(reason) => onResolve('dismissed', reason)}
          />
          <AdminReasonAction
            label="Take action"
            variant="danger"
            reasonPlaceholder="Action taken (optional)"
            loading={resolveLoading}
            onSubmit={(reason) => onResolve('actioned', reason)}
          />
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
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
