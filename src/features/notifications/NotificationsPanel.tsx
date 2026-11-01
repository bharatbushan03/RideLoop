import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useMarkNotificationsRead, useNotifications } from '@/hooks/use-rides';
import type { RootStackParamList } from '@/navigation';

type NotificationsNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Notifications'>;

function formatNotificationTime(iso: string): string {
  const elapsedMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.floor(elapsedMs / 60_000));
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} h ago`;
  }
  return `${Math.floor(hours / 24)} d ago`;
}

export function NotificationsPanel() {
  const navigation = useNavigation<NotificationsNavigationProp>();
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const rows = notifications.data ?? [];
  const unreadCount = rows.filter((item) => !item.read_at).length;

  const goHome = () => {
    navigation.navigate(routes.tabs, { screen: routes.home });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title} accessibilityRole="header">
            Notifications
          </Text>
          <Text style={styles.subtitle}>
            {unreadCount > 0
              ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`
              : 'All caught up'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close notifications and return home"
          onPress={goHome}
          style={styles.closeButton}
        >
          <Text style={styles.closeIcon}>×</Text>
        </Pressable>
      </View>

      {notifications.isLoading ? <LoadingState message="Loading notifications…" /> : null}

      {notifications.isError ? (
        <ErrorState
          message="Could not load your notifications."
          onRetry={() => void notifications.refetch()}
        />
      ) : null}

      {!notifications.isLoading && !notifications.isError && rows.length === 0 ? (
        <Card>
          <EmptyState
            title="No notifications"
            description="Ride requests, updates, and reminders will appear here."
          />
        </Card>
      ) : null}

      {!notifications.isLoading && !notifications.isError && rows.length > 0 ? (
        <Card
          title="Recent updates"
          subtitle={unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          headerAction={
            unreadCount > 0 ? (
              <Button
                label="Mark all read"
                variant="ghost"
                size="sm"
                loading={markRead.isPending}
                onPress={() => void markRead.mutateAsync()}
                style={styles.markRead}
              />
            ) : null
          }
        >
          {rows.map((item) => (
            <View key={item.id} style={[styles.notificationRow, !item.read_at && styles.unreadRow]}>
              <View style={styles.statusColumn}>
                {!item.read_at ? <View style={styles.unreadDot} /> : null}
              </View>
              <View style={styles.notificationText}>
                <Text style={[styles.notificationTitle, !item.read_at && styles.unreadTitle]}>
                  {item.title}
                </Text>
                <Text style={styles.notificationBody}>{item.body}</Text>
              </View>
              <Text style={styles.notificationTime}>{formatNotificationTime(item.created_at)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surface.containerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.sans,
    fontSize: 28,
    lineHeight: 30,
  },
  notificationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline.light,
  },
  unreadRow: {
    backgroundColor: colors.brand.primarySoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
  },
  statusColumn: {
    width: 8,
    alignItems: 'center',
    paddingTop: spacing.xs,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.state.error,
  },
  notificationText: {
    flex: 1,
    gap: 2,
  },
  notificationTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  unreadTitle: {
    fontFamily: typography.fontFamily.sansBold,
  },
  notificationBody: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  notificationTime: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  markRead: {
    alignSelf: 'flex-end',
  },
});
