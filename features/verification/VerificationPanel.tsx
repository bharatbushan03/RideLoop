import { StyleSheet, Text, View } from 'react-native';

import {
  VerificationStatusBadge,
  governmentIdVerifiedLabel,
  identityStatusMessage,
} from '@/components/verification/VerificationStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useStartVerification, useVerificationStatus } from '@/hooks/use-verification';
import type { VerificationStatus } from '@/types/verification';

type VerificationPanelProps = {
  onOpenAdmin?: () => void;
  showAdminLink?: boolean;
};

export function VerificationPanel({ onOpenAdmin, showAdminLink }: VerificationPanelProps) {
  const { data: verification, isLoading, refetch } = useVerificationStatus();
  const startVerification = useStartVerification();

  if (isLoading || !verification) {
    return <LoadingState message="Loading verification status…" />;
  }

  const status: VerificationStatus = verification.status;
  const canStart = status === 'unverified' || status === 'rejected' || status === 'expired';

  const handleStart = async () => {
    const result = await startVerification.mutateAsync();
    if (!result.ok) {
      return;
    }
    await refetch();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Identity verification</Text>

      <Card title="Status">
        <VerificationStatusBadge status={status} showFullLabel />
        <Text style={styles.body}>{identityStatusMessage(status)}</Text>
        <Text style={styles.govId}>
          {governmentIdVerifiedLabel(verification.isGovernmentIdVerified)}
        </Text>
        {verification.submittedAt ? (
          <Text style={styles.meta}>Submitted: {formatDate(verification.submittedAt)}</Text>
        ) : null}
        {verification.expiresAt && status === 'pending' ? (
          <Text style={styles.meta}>Review by: {formatDate(verification.expiresAt)}</Text>
        ) : null}
      </Card>

      <Card
        title="Closed pilot notice"
        subtitle="RideLoop does not perform government ID checks in this build. Submitting starts a manual pilot review — not automated KYC."
      />

      {canStart ? (
        <Button
          label={status === 'unverified' ? 'Start verification' : 'Submit again'}
          fullWidth
          loading={startVerification.isPending}
          onPress={() => void handleStart()}
        />
      ) : null}

      {startVerification.data && !startVerification.data.ok ? (
        <Text style={styles.error}>{startVerification.data.message}</Text>
      ) : null}

      {showAdminLink && onOpenAdmin ? (
        <Button label="Pilot admin review" variant="secondary" fullWidth onPress={onOpenAdmin} />
      ) : null}
    </View>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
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
  body: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    marginTop: spacing.sm,
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  govId: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    marginTop: spacing.sm,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
