import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import { Screen } from '@/components/layout/Screen';
import { VerificationPanel } from '@/features/verification/VerificationPanel';
import { useIsPilotAdmin } from '@/hooks/use-verification';
import { routes } from '@/constants/routes';
import type { TabParamList } from '@/src/navigation';

type VerificationScreenNavigationProp = BottomTabNavigationProp<TabParamList, 'Verification'>;

export default function VerificationScreen() {
  const navigation = useNavigation<VerificationScreenNavigationProp>();
  const { data: isAdmin } = useIsPilotAdmin();

  return (
    <Screen scroll>
      <VerificationPanel
        showAdminLink={Boolean(isAdmin)}
        onOpenAdmin={() => navigation.navigate(routes.adminReview)}
      />
    </Screen>
  );
}
