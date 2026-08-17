import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useDevMarkDriverVerification,
  useDriverVerification,
  useVerificationStatus,
} from '@/hooks/use-verification';
import type { DriverVerificationItemStatus } from '@/types/verification';
import { driverVerificationItemLabel, driverVerificationStatusLabel } from '@/utils/verification';

type DriverVerificationPanelProps = {
  onOpenIdentityVerification?: () => void;
};

export function DriverVerificationPanel({
  onOpenIdentityVerification,
}: DriverVerificationPanelProps) {
  const { data: identity, isLoading: identityLoading } = useVerificationStatus();
  const { data: driver, isLoading: driverLoading } = useDriverVerification();
  const devMark = useDevMarkDriverVerification();

  if (identityLoading || driverLoading || !identity || !driver) {
    return <LoadingState message="Loading driver verification…" />;
  }

  const completeCount =
    (identity.status === 'verified' ? 1 : 0) +
    driver.items.filter((item) => item.status === 'verified').length;
  const totalCount = driver.items.length + 1;
  const identityNeeded = identity.status !== 'verified';
  const devMarkError = devMark.isError ? errorMessage(devMark.error) : null;

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Driver verification
      </Text>

      <Card title="Publishing requirement">
        {driver.required ? (
          <>
            <Text style={styles.body}>
              The pilot requires complete driver verification before you can publish rides. Complete{' '}
              {totalCount} items to unlock publishing.
            </Text>
            {driver.complete ? (
              <View style={styles.badgeRow}>
                <Badge label="All set" tone="success" />
              </View>
            ) : (
              <View style={styles.badgeRow}>
                <Badge label={`${completeCount} of ${totalCount} complete`} tone="warning" />
              </View>
            )}
          </>
        ) : (
          <Text style={styles.body}>
            The pilot has disabled the publishing requirement — any active account can publish
            rides. This page still shows your verification status.
          </Text>
        )}
      </Card>

      <Card title="Required items">
        <VerificationRow
          label="Identity"
          status={identity.status}
          action={
            identityNeeded && onOpenIdentityVerification ? (
              <Button
                label="Open identity verification"
                variant="ghost"
                size="sm"
                onPress={onOpenIdentityVerification}
              />
            ) : null
          }
        />
        {driver.items.map((item) => {
          const pendingAction =
            devMark.isPending &&
            devMark.variables?.verificationType === item.type &&
            devMark.variables.status !== 'unverified';
          const resetting =
            devMark.isPending &&
            devMark.variables?.verificationType === item.type &&
            devMark.variables.status === 'unverified';

          return (
            <VerificationRow
              key={item.type}
              label={driverVerificationItemLabel(item.type)}
              status={item.status}
              devMock={item.isDevMock}
              action={
                __DEV__ ? (
                  <View style={styles.devActions}>
                    {item.status === 'verified' ? (
                      <Button
                        label="Reset (dev only)"
                        variant="ghost"
                        size="sm"
                        loading={resetting}
                        disabled={devMark.isPending}
                        onPress={() =>
                          void devMark.mutateAsync({
                            verificationType: item.type,
                            status: 'unverified',
                          })
                        }
                      />
                    ) : (
                      <Button
                        label="Mock verify (dev only)"
                        variant="ghost"
                        size="sm"
                        loading={pendingAction}
                        disabled={devMark.isPending}
                        onPress={() =>
                          void devMark.mutateAsync({
                            verificationType: item.type,
                            status: 'verified',
                          })
                        }
                      />
                    )}
                    {item.status === 'rejected' || item.status === 'expired' ? (
                      <Button
                        label="Mock pending (dev only)"
                        variant="ghost"
                        size="sm"
                        disabled={devMark.isPending}
                        onPress={() =>
                          void devMark.mutateAsync({
                            verificationType: item.type,
                            status: 'pending',
                          })
                        }
                      />
                    ) : null}
                  </View>
                ) : null
              }
            />
          );
        })}
        {devMarkError ? <Text style={styles.error}>{devMarkError}</Text> : null}
      </Card>

      {__DEV__ ? (
        <Card
          title="Development mode"
          subtitle="Mock buttons create DEVELOPMENT ONLY records — never a real verification. The app and database clearly mark them as such, and the pilot can disable them via the DEV_MOCK_VERIFICATION_ENABLED config."
        />
      ) : null}

      <Card
        title="Privacy"
        subtitle="Your verification details are private. Other users only ever see a generic verified badge — never which documents you submitted, your notes, or provider details."
      />
    </View>
  );
}

type VerificationRowProps = {
  label: string;
  status: DriverVerificationItemStatus;
  devMock?: boolean;
  action?: React.ReactNode;
};

function VerificationRow({ label, status, devMock = false, action }: VerificationRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.rowHeader}>
        <Text style={styles.rowLabel}>{label}</Text>
        <DriverItemBadge status={status} />
      </View>
      {devMock ? (
        <Text style={styles.devTag}>DEVELOPMENT ONLY — not a real verification</Text>
      ) : null}
      {action ? <View style={styles.rowAction}>{action}</View> : null}
    </View>
  );
}

function DriverItemBadge({ status }: { status: DriverVerificationItemStatus }) {
  switch (status) {
    case 'verified':
      return <Badge label={driverVerificationStatusLabel(status)} tone="success" />;
    case 'pending':
      return <Badge label={driverVerificationStatusLabel(status)} tone="warning" />;
    case 'rejected':
    case 'expired':
      return <Badge label={driverVerificationStatusLabel(status)} tone="accent" />;
    default:
      return <Badge label={driverVerificationStatusLabel(status)} tone="neutral" />;
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Something went wrong. Try again.';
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
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  badgeRow: {
    marginTop: spacing.md,
  },
  row: {
    gap: spacing.sm,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowLabel: {
    flexShrink: 1,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  rowAction: {
    marginTop: spacing.xs,
  },
  devActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  devTag: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.state.warning,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
