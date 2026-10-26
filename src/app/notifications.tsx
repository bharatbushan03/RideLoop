import { Screen } from '@/components/layout/Screen';
import { NotificationsPanel } from '@/features/notifications/NotificationsPanel';

export default function NotificationsScreen() {
  return (
    <Screen scroll>
      <NotificationsPanel />
    </Screen>
  );
}
