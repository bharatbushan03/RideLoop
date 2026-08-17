import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminRideRequests } from '@/hooks/use-admin';
import { rowBadge } from '@/features/admin/shared';

export function AdminRideRequestsSection() {
  const { data: requests, isLoading } = useAdminRideRequests();

  if (isLoading) {
    return <LoadingState message="Loading ride requests…" />;
  }

  if (!requests?.length) {
    return <EmptyState title="No ride requests" description="No ride requests exist yet." />;
  }

  return (
    <View style={styles.container}>
      {requests.map((request) => (
        <Card
          key={request.requestId}
          title={`${request.riderName ?? 'Rider'} → ${request.driverName ?? 'Driver'}`}
          subtitle={request.route}
        >
          <View style={styles.badges}>
            {rowBadge(
              request.status === 'accepted'
                ? 'success'
                : request.status === 'pending'
                  ? 'neutral'
                  : 'warning',
              request.status,
            )}
          </View>
          <Text style={styles.meta}>Requested {new Date(request.createdAt).toLocaleString()}</Text>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
});
