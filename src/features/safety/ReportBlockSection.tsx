import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useBlockUser, useBlocks, useReportUser, useUnblockUser } from '@/hooks/use-safety';
import { REPORT_REASON_OPTIONS, type ReportReasonOptionKey } from '@/types/safety';
import { firstName } from '@/utils/rides';

type ReportBlockSectionProps = {
  /** The user this ride's other party is — null hides the section. */
  counterpartId: string | null;
  counterpartName: string | null;
  rideId: string | null;
};

const REPORTED_MESSAGE =
  'Report submitted. A pilot admin will review it — the person you reported is never shown your report.';

/**
 * Report a user (pilot admins review) and block a user (mutual — both users
 * disappear from each other's search and cannot interact).
 */
export function ReportBlockSection({
  counterpartId,
  counterpartName,
  rideId,
}: ReportBlockSectionProps) {
  const reportUser = useReportUser();
  const block = useBlockUser();
  const unblock = useUnblockUser();
  const blocksQuery = useBlocks();

  const [selectedReason, setSelectedReason] = useState<ReportReasonOptionKey | null>(null);
  const [details, setDetails] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);

  if (!counterpartId) {
    return null;
  }

  const name = firstName(counterpartName) ?? 'this user';
  const isBlocked = (blocksQuery.data ?? []).some(
    (blockItem) => blockItem.blocked_id === counterpartId,
  );

  const submitReport = async () => {
    setReportError(null);
    if (!selectedReason) {
      setReportError('Pick a reason first.');
      return;
    }
    if (selectedReason === 'other' && !details.trim()) {
      setReportError('Please add details for the "other" reason.');
      return;
    }
    const trimmedDetails = details.trim() || null;
    try {
      await reportUser.mutateAsync({
        userId: counterpartId,
        reason: selectedReason,
        details: trimmedDetails,
        rideId,
      });
      setSelectedReason(null);
      setDetails('');
      Alert.alert('Report submitted', REPORTED_MESSAGE);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Could not submit the report.');
    }
  };

  const confirmBlock = () => {
    Alert.alert(
      `Block ${name}?`,
      'Blocking is mutual: their rides disappear from your search and you cannot request seats, contact, or share contact details with each other. You can unblock later from this screen.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Block ${name}`,
          style: 'destructive',
          onPress: () =>
            block.mutateAsync(counterpartId).catch((err: unknown) => {
              Alert.alert(
                'Could not block user',
                err instanceof Error ? err.message : 'Please try again.',
              );
            }),
        },
      ],
    );
  };

  const confirmUnblock = () => {
    Alert.alert(
      `Unblock ${name}?`,
      'You will see each other in search results again and can interact as usual.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unblock',
          onPress: () =>
            unblock.mutateAsync(counterpartId).catch((err: unknown) => {
              Alert.alert(
                'Could not unblock user',
                err instanceof Error ? err.message : 'Please try again.',
              );
            }),
        },
      ],
    );
  };

  return (
    <Card title={`Report or block ${name}`}>
      <Text style={styles.label}>Report a problem</Text>
      <View style={styles.reasonRow}>
        {REPORT_REASON_OPTIONS.map((option) => (
          <Button
            key={option.key}
            label={option.label}
            variant={selectedReason === option.key ? 'secondary' : 'ghost'}
            size="sm"
            onPress={() => setSelectedReason(option.key)}
          />
        ))}
      </View>
      <Input
        label="Details (optional)"
        placeholder="What happened? Pilot admins review every report."
        value={details}
        onChangeText={setDetails}
        multiline
        numberOfLines={3}
        maxLength={2000}
      />
      {reportError ? <Text style={styles.error}>{reportError}</Text> : null}
      <Button
        label="Submit report"
        variant="secondary"
        size="sm"
        loading={reportUser.isPending}
        onPress={() => void submitReport()}
        style={styles.action}
      />

      <View style={styles.divider} />

      <Text style={styles.label}>Blocking</Text>
      {isBlocked ? (
        <>
          <Text style={styles.blockedNote}>
            You have blocked {name}. You will not see each other in search and cannot interact.
          </Text>
          <Button
            label={`Unblock ${name}`}
            variant="ghost"
            size="sm"
            loading={unblock.isPending}
            onPress={confirmUnblock}
          />
        </>
      ) : (
        <>
          <Text style={styles.blockedNote}>
            Blocking is mutual and immediate. Use this when you never want to interact with this
            person again.
          </Text>
          <Button
            label={`Block ${name}`}
            variant="danger"
            size="sm"
            loading={block.isPending}
            onPress={confirmBlock}
          />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  label: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  reasonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.state.error,
  },
  action: {
    alignSelf: 'flex-start',
  },
  divider: {
    height: 1,
    backgroundColor: colors.surface.border,
    marginVertical: spacing.md,
  },
  blockedNote: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
    marginBottom: spacing.sm,
  },
});
