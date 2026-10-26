import { Screen } from '@/components/layout/Screen';
import { ProfilePanel } from '@/features/profile/ProfilePanel';

export default function ProfileScreen() {
  return (
    <Screen scroll performanceName="profile">
      <ProfilePanel />
    </Screen>
  );
}
