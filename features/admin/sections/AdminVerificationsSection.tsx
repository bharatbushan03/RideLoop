import { useState } from 'react';
import { Alert, Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { AdminReviewPanel } from '@/features/verification/AdminReviewPanel';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminDriverVerifications, useAdminSetDriverVerification } from '@/hooks/use-admin';
import { driverVerificationItemLabel } from '@/utils/verification';
import { errorText, rowBadge } from '@/features/admin/shared';
import type { AdminDriverVerificationItem } from '@/types/admin';
import type { VerificationStatus } from '@/types/verification';

export function AdminVerificationsSection() {
  const { data: items, isLoading, isError, error, refetch } = useAdminDriverVerifications(true);
  const setItem = useAdminSetDriverVerification();

  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [rejectingItem, setRejectingItem] = useState<AdminDriverVerificationItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');

  const filteredItems = (items ?? []).filter((item) => {
    if (filter === 'all') return true;
    return item.status === filter;
  });

  const handleApprove = async (item: AdminDriverVerificationItem) => {
    Alert.alert(
      'Approve Verification',
      `Approve ${driverVerificationItemLabel(item.verificationType)} for ${item.fullName ?? 'this user'}? This will grant a 12-month validity window.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          style: 'default',
          onPress: async () => {
            await setItem.mutateAsync({
              userId: item.userId,
              verificationType: item.verificationType,
              status: 'verified',
              notes: 'Verified by safety administrator.',
            });
            await refetch();
          },
        },
      ],
    );
  };

  const handleConfirmReject = async () => {
    if (!rejectingItem) return;
    const reason =
      rejectionReason.trim() || 'Document does not meet safety standards. Please re-upload.';

    await setItem.mutateAsync({
      userId: rejectingItem.userId,
      verificationType: rejectingItem.verificationType,
      status: 'rejected',
      notes: reason,
    });

    setRejectingItem(null);
    setRejectionReason('');
    await refetch();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Identity Verification Queue</Text>
      <AdminReviewPanel />

      <Text style={styles.sectionTitle}>Driver Documents & Verification Queue</Text>
      <Text style={styles.subtitle}>
        Review submitted driver licences, vehicle registration certificates, and insurance policies.
        Approved items receive a 12-month validity window.
      </Text>

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        {(['all', 'pending', 'verified', 'rejected'] as const).map((tab) => (
          <Pressable
            key={tab}
            style={[styles.filterPill, filter === tab && styles.filterPillActive]}
            onPress={() => setFilter(tab)}
          >
            <Text style={[styles.filterPillText, filter === tab && styles.filterPillTextActive]}>
              {tab.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      {isLoading ? <LoadingState message="Loading driver verification queue…" /> : null}

      {!isLoading && isError ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load the driver verification queue.'
          }
          onRetry={() => void refetch()}
        />
      ) : null}

      {!isLoading && !isError && !filteredItems.length ? (
        <EmptyState
          title="No driver verification items"
          description={
            filter === 'pending'
              ? 'No pending driver verification requests right now.'
              : 'No verification records match the selected filter.'
          }
        />
      ) : null}

      {filteredItems.length ? (
        <View style={styles.list}>
          {filteredItems.map((item) => (
            <AdminDriverVerificationCard
              key={`${item.userId}:${item.verificationType}`}
              item={item}
              loading={setItem.isPending}
              error={setItem.isError ? errorText(setItem.error) : null}
              onApprove={() => void handleApprove(item)}
              onReject={() => {
                setRejectingItem(item);
                setRejectionReason('');
              }}
              onPreviewImage={(url) => setPreviewImageUrl(url)}
            />
          ))}
        </View>
      ) : null}

      {/* Document Image Preview Modal */}
      <Modal
        visible={Boolean(previewImageUrl)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewImageUrl(null)}
      >
        <View style={styles.imageModalBackdrop}>
          <Pressable style={styles.imageModalClose} onPress={() => setPreviewImageUrl(null)}>
            <Text style={styles.imageModalCloseText}>✕ Close Preview</Text>
          </Pressable>
          {previewImageUrl ? (
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.fullImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>

      {/* Rejection Reason Prompt Modal */}
      <Modal
        visible={Boolean(rejectingItem)}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setRejectingItem(null)}
      >
        <View style={styles.rejectionModalBackdrop}>
          <View style={styles.rejectionModalContent}>
            <Text style={styles.rejectionModalTitle}>Reject Verification Item</Text>
            <Text style={styles.rejectionModalSub}>
              Provide feedback for {rejectingItem?.fullName ?? 'the driver'} explaining why this
              document was rejected so they can fix and re-upload.
            </Text>

            <TextInput
              style={styles.rejectionInput}
              placeholder="e.g. Document image is blurry, name does not match, or licence has expired."
              placeholderTextColor={colors.text.tertiary}
              value={rejectionReason}
              onChangeText={setRejectionReason}
              multiline
              numberOfLines={4}
            />

            <View style={styles.rejectionModalActions}>
              <Button label="Cancel" variant="ghost" onPress={() => setRejectingItem(null)} />
              <Button
                label="Reject Document"
                variant="danger"
                loading={setItem.isPending}
                onPress={handleConfirmReject}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

type AdminDriverVerificationCardProps = {
  item: AdminDriverVerificationItem;
  loading: boolean;
  error: string | null;
  onApprove: () => void;
  onReject: () => void;
  onPreviewImage: (url: string) => void;
};

function AdminDriverVerificationCard({
  item,
  loading,
  error,
  onApprove,
  onReject,
  onPreviewImage,
}: AdminDriverVerificationCardProps) {
  const metadata = item.metadata ?? {};

  return (
    <Card
      title={driverVerificationItemLabel(item.verificationType)}
      subtitle={`Applicant: ${item.fullName ?? 'Unknown user'} (${item.email ?? 'No email'})`}
    >
      <View style={styles.badges}>
        <DriverItemStatusBadge status={item.status} />
        {item.isDevMock ? rowBadge('warning', 'DEV ONLY') : null}
        {item.expiresAt ? (
          <Text style={styles.expiry}>
            Valid until: {new Date(item.expiresAt).toLocaleDateString()}
          </Text>
        ) : null}
      </View>

      {/* Structured Metadata Display */}
      {Object.keys(metadata).length > 0 ? (
        <View style={styles.metaContainer}>
          <Text style={styles.metaTitle}>Submitted Details:</Text>
          {Object.entries(metadata).map(([key, value]) => {
            if (value === null || value === undefined || value === '') return null;
            const formattedKey = key
              .replace(/([A-Z])/g, ' $1')
              .replace(/^./, (str) => str.toUpperCase());
            return (
              <View key={key} style={styles.metaRow}>
                <Text style={styles.metaKey}>{formattedKey}:</Text>
                <Text style={styles.metaVal}>{String(value)}</Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Document Images */}
      {item.documentUrl || item.documentUrlBack ? (
        <View style={styles.docsSection}>
          <Text style={styles.docsSectionTitle}>Uploaded Documents:</Text>
          <View style={styles.docsGrid}>
            {item.documentUrl ? (
              <Pressable
                style={styles.docThumbBox}
                onPress={() => onPreviewImage(item.documentUrl!)}
              >
                <Image source={{ uri: item.documentUrl }} style={styles.docThumbnail} />
                <Text style={styles.docThumbLabel}>Primary Document (Tap to Zoom)</Text>
              </Pressable>
            ) : null}

            {item.documentUrlBack ? (
              <Pressable
                style={styles.docThumbBox}
                onPress={() => onPreviewImage(item.documentUrlBack!)}
              >
                <Image source={{ uri: item.documentUrlBack }} style={styles.docThumbnail} />
                <Text style={styles.docThumbLabel}>Back Side (Tap to Zoom)</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Admin Notes / Reviewer notes */}
      {item.notes ? (
        <View style={styles.notesBox}>
          <Text style={styles.notesLabel}>Notes / Feedback:</Text>
          <Text style={styles.notesText}>{item.notes}</Text>
        </View>
      ) : null}

      {/* Actions */}
      <View style={styles.actions}>
        {item.status !== 'verified' ? (
          <Button
            label="Approve & Verify (12 Months)"
            variant="primary"
            size="sm"
            loading={loading}
            onPress={onApprove}
          />
        ) : (
          <Button
            label="Revoke Approval"
            variant="danger"
            size="sm"
            loading={loading}
            onPress={onReject}
          />
        )}

        {item.status !== 'rejected' && item.status !== 'verified' ? (
          <Button
            label="Reject with Feedback"
            variant="danger"
            size="sm"
            loading={loading}
            onPress={onReject}
          />
        ) : null}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Card>
  );
}

function DriverItemStatusBadge({ status }: { status: VerificationStatus }) {
  const tone: 'neutral' | 'success' | 'warning' | 'error' =
    status === 'verified'
      ? 'success'
      : status === 'pending'
        ? 'warning'
        : status === 'rejected'
          ? 'error'
          : 'neutral';
  const label =
    status === 'verified'
      ? 'Verified'
      : status === 'pending'
        ? 'Pending Review'
        : status === 'rejected'
          ? 'Rejected'
          : status === 'expired'
            ? 'Expired'
            : 'Not Started';

  return <Badge label={label} tone={tone} />;
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.lg,
    color: colors.text.primary,
    marginTop: spacing.md,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginVertical: spacing.xs,
  },
  filterPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.background,
  },
  filterPillActive: {
    backgroundColor: colors.brand.primary,
    borderColor: colors.brand.primary,
  },
  filterPillText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  filterPillTextActive: {
    color: colors.surface.background,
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
  metaContainer: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.xxs,
  },
  metaTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.text.primary,
    marginBottom: spacing.xxs,
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  metaKey: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    width: 140,
  },
  metaVal: {
    flex: 1,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.primary,
  },
  docsSection: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  docsSectionTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.text.primary,
  },
  docsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  docThumbBox: {
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.brand.primaryMuted,
    backgroundColor: colors.surface.background,
    alignItems: 'center',
    padding: spacing.xxs,
  },
  docThumbnail: {
    width: 140,
    height: 95,
    borderRadius: radius.sm,
    resizeMode: 'cover',
  },
  docThumbLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 10,
    color: colors.brand.primary,
    marginTop: spacing.xxs,
  },
  notesBox: {
    marginTop: spacing.sm,
    padding: spacing.xs,
    backgroundColor: 'rgba(0,0,0,0.02)',
    borderRadius: radius.sm,
  },
  notesLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  notesText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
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
  imageModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  imageModalClose: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    zIndex: 10,
  },
  imageModalCloseText: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
  },
  fullImage: {
    width: '100%',
    height: '80%',
  },
  rejectionModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 35, 30, 0.65)',
    justifyContent: 'flex-end',
  },
  rejectionModalContent: {
    backgroundColor: colors.surface.backgroundElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  rejectionModalTitle: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.lg,
    color: colors.text.primary,
  },
  rejectionModalSub: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  rejectionInput: {
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    backgroundColor: colors.surface.background,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  rejectionModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
});
