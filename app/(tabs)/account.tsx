import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useEffect } from 'react';

import { routes } from '@/constants/routes';
import type { TabParamList } from '@/src/navigation';

type AccountScreenNavigationProp = BottomTabNavigationProp<TabParamList, 'Account'>;

export default function LegacyAccountRedirect() {
  const navigation = useNavigation<AccountScreenNavigationProp>();

  useEffect(() => {
    navigation.navigate(routes.profile);
  }, [navigation]);

  return null;
}
