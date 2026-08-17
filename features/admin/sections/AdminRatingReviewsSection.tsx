import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminRatingReports, useAdminResolveRatingReport } from '@/hooks/use-admin';
import { errorText, rowBadge } from '@/features/admin/shared';

export function AdminRatingReviewsSection() {
  const { data: reports, isLoading } = useAdminRatingReports();
  const resolve = useAdminResolveRatingReport();

  if (isLoading) {
    return <LoadingState message="Loading rating reviews…" />;
  }

  if (!reports?.length) {
    return <EmptyState title="No rating reviews" description="No rating reports exist yet." />;
  }

  return (
    <View style={styles.container}>
      {reports.map((report) => (
        <Card
          key={report.reportId}
          title={`${report.rateeName ?? 'Ratee'} · ${report.score}/5`}
          subtitle={`${report.reason} · ${new Date(report.createdAt).toLocaleString()}`}
        >
          {report.comment ? <Text style={styles.comment}>“{report.comment}”</Text> : null}
          {report.reporterName ? (
            <Text style={styles.meta}>Reported by {report.reporterName}</Text>
          ) : null}

          <View style={styles.badges}>
            {rowBadge(
              report.status === 'open'
                ? 'warning'
                : report.status === 'removed'
                  ? 'success'
                  : 'neutral',
              report.status,
            )}
            {report.resolvedAt ? (
              <Text style={styles.meta}>
                resolved {new Date(report.resolvedAt).toLocaleString()}
              </Text>
            ) : null}
          </View>

          {report.status === 'open' ? (
            <View style={styles.actions}>
              <Button
                label="Dismiss"
                variant="secondary"
                size="sm"
                loading={resolve.isPending}
                onPress={() =>
                  void resolve.mutateAsync({ reportId: report.reportId, status: 'dismissed' })
                }
              />
              <Button
                label="Remove rating"
                variant="danger"
                size="sm"
                loading={resolve.isPending}
                onPress={() =>
                  void resolve.mutateAsync({ reportId: report.reportId, status: 'removed' })
                }
              />
            </View>
          ) : null}

          {resolve.isError ? <Text style={styles.error}>{errorText(resolve.error)}</Text> : null}
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  comment: {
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
    flexDirection: 'row',
    flexWrap: 'wrap',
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
