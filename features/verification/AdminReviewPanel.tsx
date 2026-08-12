import { StyleSheet, Text, View } from 'react-native';

import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useAdminReviewVerification,
  usePendingVerifications,
} from '@/hooks/use-verification';
import type { AdminReviewDecision, PendingVerificationReview } from '@/types/verification';

export function AdminReviewPanel() {
  const { data: pending, isLoading, refetch } = usePendingVerifications(true);
  const review = useAdminReviewVerification();

  if (isLoading) {
    return <LoadingState message="Loading review queue…" />;
  }

  if (!pending?.length) {
    return (
      <EmptyState
        title="No pending verifications"
        description="When users submit identity verification in the closed pilot, they appear here for manual review."
      />
    );
  }

  const handleReview = async (
    item: PendingVerificationReview,
    decision: AdminReviewDecision,
  ) => {
    await review.mutateAsync({
      verificationId: item.verificationId,
      decision,
      notes: `Pilot manual review: ${decision}`,
    });
    await refetch();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Pilot admin review</Text>
      <Text style={styles.subtitle}>
        Manual workflow only. Approving marks the user as identity-verified in the backend — this
        is not automated government ID verification.
      </Text>

      {pending.map((item) => (
        <Card key={item.verificationId} title={item.fullName ?? 'Unknown user'}>
          <Text style={styles.row}>Email: {item.email ?? '—'}</Text>
          <Text style={styles.row}>Provider: {item.provider}</Text>
          <Text style={styles.row}>Submitted: {new Date(item.submittedAt).toLocaleString()}</Text>
          <VerificationStatusBadge status="pending" />

          <View style={styles.actions}>
            <Button
              label="Approve"
              size="sm"
              loading={review.isPending}
              onPress={() => void handleReview(item, 'verified')}
            />
            <Button
              label="Reject"
              variant="secondary"
              size="sm"
              loading={review.isPending}
              onPress={() => void handleReview(item, 'rejected')}
            />
            <Button
              label="Expire"
              variant="ghost"
              size="sm"
              loading={review.isPending}
              onPress={() => void handleReview(item, 'expired')}
            />
          </View>
        </Card>
      ))}

      {review.isError ? (
        <Text style={styles.error}>
          {review.error instanceof Error ? review.error.message : 'Review failed'}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  row: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginTop: spacing.xxs,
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
  },
});
