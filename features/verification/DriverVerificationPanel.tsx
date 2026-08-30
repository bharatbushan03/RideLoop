import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useDevMarkDriverVerification,
  useDriverVerification,
  useVerificationStatus,
} from '@/hooks/use-verification';
import { DriverVerificationModal } from '@/features/verification/DriverVerificationModal';
import type { DriverVerificationItem, DriverVerificationItemStatus } from '@/types/verification';
import { driverVerificationItemLabel, driverVerificationStatusLabel } from '@/utils/verification';

type DriverVerificationPanelProps = {
  onOpenIdentityVerification?: () => void;
};

export function DriverVerificationPanel({
  onOpenIdentityVerification,
}: DriverVerificationPanelProps) {
  const {
    data: identity,
    isLoading: identityLoading,
    isError: identityError,
    refetch: refetchIdentity,
  } = useVerificationStatus();
  const {
    data: driver,
    isLoading: driverLoading,
    isError: driverError,
    refetch: refetchDriver,
  } = useDriverVerification();
  const devMark = useDevMarkDriverVerification();

  const [activeModalItem, setActiveModalItem] = useState<DriverVerificationItem | null>(null);

  if (identityLoading || driverLoading) {
    return <LoadingState message="Loading driver verification…" />;
  }

  if (identityError || driverError || !identity || !driver) {
    return (
      <ErrorState
        message={
          identityError
            ? 'Could not load verification status. Check your connection and try again.'
            : driverError
              ? 'Could not load driver verification. Check your connection and try again.'
              : !identity
                ? 'Verification data not available.'
                : !driver
                  ? 'Driver verification data not available.'
                  : 'Unknown verification error.'
        }
        onRetry={() => {
          void refetchIdentity();
          void refetchDriver();
        }}
      />
    );
  }

  const completeCount =
    (identity.status === 'verified' ? 1 : 0) +
    driver.items.filter((item) => item.status === 'verified').length;
  const totalCount = driver.items.length + 1;
  const progressPercent = Math.round((completeCount / totalCount) * 100);
  const identityNeeded = identity.status !== 'verified';
  const devMarkError = devMark.isError ? errorMessage(devMark.error) : null;

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Driver Verification
      </Text>

      {/* Progress & Overview Card */}
      <Card title="Verification Progress">
        <Text style={styles.body}>
          {driver.required
            ? 'To publish and offer rides in RideLoop, complete all required verification steps below. Our safety team reviews all documents to ensure rider and driver safety.'
            : 'Driver verification is optional but highly recommended to build trust and earn the Verified Driver badge.'}
        </Text>

        <View style={styles.progressContainer}>
          <View style={styles.progressBarBackground}>
            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
          </View>
          <View style={styles.progressStats}>
            <Text style={styles.progressLabel}>
              {completeCount} of {totalCount} items completed ({progressPercent}%)
            </Text>
            {driver.complete ? (
              <Badge label="Full Verified Driver" tone="success" />
            ) : (
              <Badge label="Verification In Progress" tone="warning" />
            )}
          </View>
        </View>
      </Card>

      {/* Verification Items Card */}
      <Card title="Verification Documents & Checks">
        {/* Identity Item */}
        <View style={styles.itemCard}>
          <View style={styles.itemHeader}>
            <View style={styles.itemInfo}>
              <Text style={styles.itemTitle}>1. Government Identity</Text>
              <Text style={styles.itemDescription}>
                Basic account identity confirmation for all RideLoop members.
              </Text>
            </View>
            <DriverItemBadge status={identity.status} />
          </View>
          {identityNeeded && onOpenIdentityVerification ? (
            <View style={styles.itemAction}>
              <Button
                label="Verify Identity"
                variant="secondary"
                size="sm"
                onPress={onOpenIdentityVerification}
              />
            </View>
          ) : null}
        </View>

        {/* 4 Driver Specific Verification Items */}
        {driver.items.map((item, index) => {
          const itemIndex = index + 2;
          const isVerified = item.status === 'verified';
          const isPending = item.status === 'pending';
          const isRejected = item.status === 'rejected';

          return (
            <View key={item.type} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemTitle}>
                    {itemIndex}. {driverVerificationItemLabel(item.type)}
                  </Text>
                  <Text style={styles.itemDescription}>{getItemSummary(item)}</Text>
                </View>
                <DriverItemBadge status={item.status} />
              </View>

              {/* Document Thumbnail Preview if uploaded */}
              {item.documentUrl ? (
                <View style={styles.thumbnailRow}>
                  <Image source={{ uri: item.documentUrl }} style={styles.thumbnail} />
                  <View style={styles.thumbnailInfo}>
                    <Text style={styles.thumbnailLabel}>Document Uploaded</Text>
                    {item.verifiedAt ? (
                      <Text style={styles.thumbnailMeta}>
                        Verified on {new Date(item.verifiedAt).toLocaleDateString()}
                      </Text>
                    ) : null}
                    {item.expiresAt ? (
                      <Text style={styles.thumbnailMeta}>
                        Valid until {new Date(item.expiresAt).toLocaleDateString()}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ) : null}

              {/* Rejection Notes */}
              {isRejected && item.notes ? (
                <View style={styles.rejectionBox}>
                  <Text style={styles.rejectionTitle}>Reviewer Feedback:</Text>
                  <Text style={styles.rejectionText}>{item.notes}</Text>
                </View>
              ) : null}

              {/* User Action Button */}
              <View style={styles.itemAction}>
                {isVerified ? (
                  <Button
                    label="View / Update"
                    variant="ghost"
                    size="sm"
                    onPress={() => setActiveModalItem(item)}
                  />
                ) : isPending ? (
                  <View style={styles.pendingActionRow}>
                    <Text style={styles.pendingSubText}>Awaiting safety team review</Text>
                    <Button
                      label="Update"
                      variant="ghost"
                      size="sm"
                      onPress={() => setActiveModalItem(item)}
                    />
                  </View>
                ) : isRejected ? (
                  <Button
                    label="Update & Resubmit"
                    variant="danger"
                    size="sm"
                    onPress={() => setActiveModalItem(item)}
                  />
                ) : (
                  <Button
                    label="Upload & Verify"
                    variant="primary"
                    size="sm"
                    onPress={() => setActiveModalItem(item)}
                  />
                )}
              </View>
            </View>
          );
        })}

        {devMarkError ? <Text style={styles.error}>{devMarkError}</Text> : null}
      </Card>

      {/* Dev Only Section for Local Debugging */}
      {__DEV__ ? (
        <Card
          title="Development Tools"
          subtitle="Quickly toggle verification states for testing in development builds."
        >
          <View style={styles.devActions}>
            {driver.items.map((item) => (
              <Button
                key={`dev-${item.type}`}
                label={
                  item.status === 'verified'
                    ? `Reset ${driverVerificationItemLabel(item.type).slice(0, 10)}`
                    : `Mock ${driverVerificationItemLabel(item.type).slice(0, 10)}`
                }
                variant="ghost"
                size="sm"
                loading={devMark.isPending && devMark.variables?.verificationType === item.type}
                disabled={devMark.isPending}
                onPress={() =>
                  void devMark.mutateAsync({
                    verificationType: item.type,
                    status: item.status === 'verified' ? 'unverified' : 'verified',
                  })
                }
              />
            ))}
          </View>
        </Card>
      ) : null}

      <Card
        title="Privacy & Security"
        subtitle="Your documents and personal information are encrypted and never shared with other users. Only verified status badges are shown publicly."
      />

      {/* Verification Upload Modal */}
      <DriverVerificationModal
        visible={Boolean(activeModalItem)}
        item={activeModalItem}
        onClose={() => setActiveModalItem(null)}
        onSuccess={() => {
          void refetchDriver();
          void refetchIdentity();
        }}
      />
    </View>
  );
}

function getItemSummary(item: DriverVerificationItem): string {
  if (item.status === 'verified') {
    return 'Document verified and approved.';
  }
  if (item.status === 'pending') {
    return 'Submitted for administrative safety review.';
  }
  if (item.status === 'rejected') {
    return 'Action required: Document rejected. Please re-upload.';
  }
  switch (item.type) {
    case 'driving_license':
      return 'Official driving licence front & back.';
    case 'vehicle':
      return 'Vehicle make, model, registration number & RC document.';
    case 'insurance':
      return 'Valid comprehensive or third-party insurance certificate.';
    case 'background_check':
      return 'Driver safety declaration and emergency contact.';
  }
}

function DriverItemBadge({ status }: { status: DriverVerificationItemStatus }) {
  switch (status) {
    case 'verified':
      return <Badge label={driverVerificationStatusLabel(status)} tone="success" />;
    case 'pending':
      return <Badge label="Pending Review" tone="warning" />;
    case 'rejected':
      return <Badge label="Action Required" tone="error" />;
    case 'expired':
      return <Badge label="Expired" tone="accent" />;
    default:
      return <Badge label="Not Started" tone="neutral" />;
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
    gap: spacing.lg,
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
  progressContainer: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  progressBarBackground: {
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.surface.border,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.brand.primary,
    borderRadius: radius.full,
  },
  progressStats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  itemCard: {
    backgroundColor: colors.surface.backgroundElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.md,
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  itemInfo: {
    flex: 1,
    gap: spacing.xxs,
  },
  itemTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  itemDescription: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  thumbnailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface.background,
    padding: spacing.xs,
    borderRadius: radius.md,
  },
  thumbnail: {
    width: 60,
    height: 44,
    borderRadius: radius.sm,
    resizeMode: 'cover',
  },
  thumbnailInfo: {
    flex: 1,
  },
  thumbnailLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.primary,
  },
  thumbnailMeta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 10,
    color: colors.text.tertiary,
  },
  rejectionBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderLeftWidth: 3,
    borderLeftColor: colors.state.error,
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  rejectionTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.state.error,
  },
  rejectionText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.primary,
    marginTop: spacing.xxs,
  },
  itemAction: {
    alignSelf: 'flex-end',
  },
  pendingActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pendingSubText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  devActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
    marginTop: spacing.sm,
  },
});
