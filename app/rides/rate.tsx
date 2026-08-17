import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen } from '@/components/layout/Screen';
import { RateRidePanel } from '@/features/ratings/RateRidePanel';
import type { RootStackParamList } from '@/src/navigation';

export default function RateRideScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'RateRide'>>();

  return (
    <Screen scroll>
      <RateRidePanel params={route.params} />
    </Screen>
  );
}
