import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen } from '@/components/layout/Screen';
import { RideSuccessPanel } from '@/features/rides/RideSuccessPanel';
import type { RootStackParamList } from '@/src/navigation';

export default function RideSuccessScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'RideSuccess'>>();

  return (
    <Screen scroll>
      <RideSuccessPanel params={route.params} />
    </Screen>
  );
}
