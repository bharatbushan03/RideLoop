import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '@/components/layout/Screen';
import { DriverVerificationPanel } from '@/features/verification/DriverVerificationPanel';
import { routes } from '@/constants/routes';
import type { RootStackParamList } from '@/src/navigation';

export default function DriverVerificationScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <Screen scroll>
      <DriverVerificationPanel
        onOpenIdentityVerification={() =>
          navigation.navigate('Main', { screen: routes.verification })
        }
      />
    </Screen>
  );
}
