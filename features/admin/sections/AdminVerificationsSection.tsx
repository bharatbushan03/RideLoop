import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { AdminReviewPanel } from '@/features/verification/AdminReviewPanel';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminDriverVerifications, useAdminSetDriverVerification } from '@/hooks/use-admin';
import { driverVerificationItemLabel } from '@/utils/verification';
import { errorText, rowBadge } from '@/features/admin/shared';
import type { AdminDriverVerificationItem } from '@/types/admin';

export function AdminVerificationsSection() {
  const { data: items, isLoading } = useAdminDriverVerifications(true);
  const setItem = useAdminSetDriverVerification();

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Identity verification</Text>
      <AdminReviewPanel />

      <Text style={styles.sectionTitle}>Driver verification queue</Text>
      <Text style={styles.subtitle}>
        Marking an item verified starts a 12-month validity window. Evidence review happens outside
        the app for now.
      </Text>

      {isLoading ? <LoadingState message="Loading driver verification…" /> : null}

      {!isLoading && !items?.length ? (
        <EmptyState
          title="Nothing to review"
          description="No driver verification records exist yet."
        />
      ) : null}

      {items?.length ? (
        <View style={styles.list}>
          {items.map((item) => (
            <AdminDriverVerificationCard
              key={`${item.userId}:${item.verificationType}`}
              item={item}
              loading={setItem.isPending}
              error={setItem.isError ? errorText(setItem.error) : null}
              onSet={(status, notes) =>
                void setItem.mutateAsync({
                  userId: item.userId,
                  verificationType: item.verificationType,
                  status,
                  notes,
                })
              }
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

type AdminDriverVerificationCardProps = {
  item: AdminDriverVerificationItem;
  loading: boolean;
  error: string | null;
  onSet: (status: 'verified' | 'rejected' | 'unverified', notes: string) => void;
};

function AdminDriverVerificationCard({
  item,
  loading,
  error,
  onSet,
}: AdminDriverVerificationCardProps) {
  return (
    <Card
      title={driverVerificationItemLabel(item.verificationType)}
      subtitle={item.fullName ?? 'Unknown user'}
    >
      <View style={styles.badges}>
        <VerificationStatusBadge status={item.status} />
        {item.isDevMock ? rowBadge('warning', 'DEV ONLY') : null}
        {item.expiresAt ? (
          <Text style={styles.expiry}>expires {new Date(item.expiresAt).toLocaleDateString()}</Text>
        ) : null}
      </View>
      {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
      {item.status !== 'verified' ? (
        <View style={styles.actions}>
          <Button
            label="Mark verified"
            variant="primary"
            size="sm"
            loading={loading}
            onPress={() => onSet('verified', 'Verified by pilot staff.')}
          />
        </View>
      ) : null}
      {item.status === 'verified' ? (
        <View style={styles.actions}>
          <Button
            label="Revoke"
            variant="danger"
            size="sm"
            loading={loading}
            onPress={() => onSet('rejected', 'Revoked by pilot staff.')}
          />
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.lg,
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  list: {
    gap: spacing.md,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  expiry: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  notes: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
  actions: {
    marginTop: spacing.md,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
    marginTop: spacing.sm,
  },
});
