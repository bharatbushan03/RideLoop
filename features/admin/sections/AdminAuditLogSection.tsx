import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminAuditLog } from '@/hooks/use-admin';

export function AdminAuditLogSection() {
  const { data: entries, isLoading } = useAdminAuditLog();

  if (isLoading) {
    return <LoadingState message="Loading audit log…" />;
  }

  if (!entries?.length) {
    return <EmptyState title="No audit entries" description="No staff actions recorded yet." />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.note}>
        Every staff action is recorded server-side with the acting user, target, reason and changes.
        Entries cannot be forged by clients.
      </Text>
      {entries.map((entry) => (
        <Card
          key={entry.logId}
          title={entry.action}
          subtitle={`${entry.actorName ?? 'Staff'} · ${new Date(entry.createdAt).toLocaleString()}`}
        >
          <Text style={styles.meta}>
            Target: {entry.targetType} {entry.targetId}
          </Text>
          {entry.reason ? <Text style={styles.meta}>Reason: {entry.reason}</Text> : null}
          {entry.changes &&
          typeof entry.changes === 'object' &&
          Object.keys(entry.changes).length ? (
            <Text style={styles.meta}>Changes: {JSON.stringify(entry.changes)}</Text>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  note: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
});
