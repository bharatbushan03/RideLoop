import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen } from '@/components/layout/Screen';
import { SafetyCenterPanel } from '@/features/safety/SafetyCenterPanel';
import type { RootStackParamList } from '@/src/navigation';

export default function SafetyCenterScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'SafetyCenter'>>();

  return (
    <Screen scroll>
      <SafetyCenterPanel params={route.params} />
    </Screen>
  );
}
