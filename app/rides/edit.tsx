import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen } from '@/components/layout/Screen';
import { EditRidePanel } from '@/features/rides/EditRidePanel';
import type { RootStackParamList } from '@/src/navigation';

export default function EditRideScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'EditRide'>>();

  return (
    <Screen scroll>
      <EditRidePanel rideId={route.params.rideId} />
    </Screen>
  );
}
