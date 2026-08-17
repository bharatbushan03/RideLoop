import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen } from '@/components/layout/Screen';
import { RequestSeatPanel } from '@/features/rides/RequestSeatPanel';
import type { RootStackParamList } from '@/src/navigation';

export default function RequestSeatScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'RequestSeat'>>();

  return (
    <Screen scroll>
      <RequestSeatPanel params={route.params} />
    </Screen>
  );
}
