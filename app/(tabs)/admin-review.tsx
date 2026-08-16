import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useEffect } from 'react';

import { Screen } from '@/components/layout/Screen';
import { LoadingState } from '@/components/ui/LoadingState';
import { AdminReviewPanel } from '@/features/verification/AdminReviewPanel';
import { useIsPilotAdmin } from '@/hooks/use-verification';
import { routes } from '@/constants/routes';
import type { TabParamList } from '@/src/navigation';

type AdminReviewScreenNavigationProp = BottomTabNavigationProp<TabParamList, 'AdminReview'>;

export default function AdminReviewScreen() {
  const navigation = useNavigation<AdminReviewScreenNavigationProp>();
  const { data: isAdmin, isLoading } = useIsPilotAdmin();

  useEffect(() => {
    if (!isLoading && !isAdmin) {
      navigation.navigate(routes.profile);
    }
  }, [navigation, isLoading, isAdmin]);

  if (isLoading) {
    return <LoadingState fullScreen message="Checking admin access…" />;
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <Screen scroll>
      <AdminReviewPanel />
    </Screen>
  );
}
