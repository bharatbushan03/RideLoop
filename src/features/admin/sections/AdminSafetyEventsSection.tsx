import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminAcknowledgeSafetyEvent, useAdminSafetyEvents } from '@/hooks/use-admin';
import { AdminReasonAction, errorText, rowBadge } from '@/features/admin/shared';
import type { AdminSafetyEvent } from '@/types/admin';

export function AdminSafetyEventsSection() {
  const { data: events, isLoading, isError, error } = useAdminSafetyEvents();
  const acknowledge = useAdminAcknowledgeSafetyEvent();

  if (isLoading) {
    return <LoadingState message="Loading safety events…" />;
  }

  if (isError) {
    return (
      <ErrorState
        message={
          error instanceof Error
            ? error.message
            : 'Could not load safety events. Check your connection and try again.'
        }
        onRetry={() => {}}
      />
    );
  }

  if (!events?.length) {
    return <EmptyState title="No safety events" description="No safety events recorded." />;
  }

  return (
    <View style={styles.container}>
      {events.map((event) => (
        <AdminSafetyEventCard
          key={event.eventId}
          event={event}
          acknowledgeLoading={
            acknowledge.isPending && acknowledge.variables?.eventId === event.eventId
          }
          error={acknowledge.isError ? errorText(acknowledge.error) : null}
          onAcknowledge={(reason) =>
            void acknowledge.mutateAsync({ eventId: event.eventId, reason })
          }
        />
      ))}
    </View>
  );
}

type AdminSafetyEventCardProps = {
  event: AdminSafetyEvent;
  acknowledgeLoading: boolean;
  error: string | null;
  onAcknowledge: (reason: string) => void;
};

function AdminSafetyEventCard({
  event,
  acknowledgeLoading,
  error,
  onAcknowledge,
}: AdminSafetyEventCardProps) {
  return (
    <Card
      title={String(event.eventType).replace(/_/g, ' ')}
      subtitle={`${event.userName ?? 'User'} · ${new Date(event.createdAt).toLocaleString()}`}
    >
      {event.targetUserName ? (
        <Text style={styles.meta}>Involved: {event.targetUserName}</Text>
      ) : null}
      {event.rideId ? <Text style={styles.meta}>Ride: {event.rideId}</Text> : null}
      <Text style={styles.meta}>Details: {JSON.stringify(event.metadata)}</Text>

      <View style={styles.badges}>
        {event.reviewedAt
          ? rowBadge('success', `acknowledged by ${event.reviewedByName ?? 'staff'}`)
          : rowBadge('warning', 'pending review')}
        {event.reviewNotes ? <Text style={styles.meta}>{event.reviewNotes}</Text> : null}
      </View>

      {!event.reviewedAt ? (
        <View style={styles.action}>
          <AdminReasonAction
            label="Acknowledge"
            variant="primary"
            reasonPlaceholder="Notes (optional)"
            loading={acknowledgeLoading}
            onSubmit={onAcknowledge}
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
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  action: {
    marginTop: spacing.md,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
    marginTop: spacing.sm,
  },
});
