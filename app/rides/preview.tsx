import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen } from '@/components/layout/Screen';
import { RidePreviewPanel } from '@/features/rides/RidePreviewPanel';
import type { RootStackParamList } from '@/src/navigation';

export default function RidePreviewScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'RidePreview'>>();

  return (
    <Screen scroll>
      <RidePreviewPanel params={route.params} />
    </Screen>
  );
}
