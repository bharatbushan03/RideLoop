import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect } from 'react';

import { Screen } from '@/components/layout/Screen';
import { LoadingState } from '@/components/ui/LoadingState';
import { AdminDashboardPanel } from '@/features/admin/AdminDashboardPanel';
import { useAdminRole } from '@/hooks/use-admin';
import { routes } from '@/constants/routes';
import type { RootStackParamList } from '@/src/navigation';

type AdminDashboardNavigationProp = NativeStackNavigationProp<RootStackParamList, 'AdminDashboard'>;

export default function AdminDashboardScreen() {
  const navigation = useNavigation<AdminDashboardNavigationProp>();
  const { data: role, isLoading } = useAdminRole();

  const isStaff = role === 'admin' || role === 'moderator';

  useEffect(() => {
    if (!isLoading && !isStaff) {
      navigation.navigate('Main', { screen: routes.profile });
    }
  }, [navigation, isLoading, isStaff]);

  if (isLoading) {
    return <LoadingState fullScreen message="Checking staff access…" />;
  }

  if (!isStaff) {
    return null;
  }

  return (
    <Screen scroll>
      <AdminDashboardPanel role={role} />
    </Screen>
  );
}
