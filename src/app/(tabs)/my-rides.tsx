import { Screen } from '@/components/layout/Screen';
import { MyRidesPanel } from '@/features/rides/MyRidesPanel';

export default function MyRidesScreen() {
  return (
    <Screen scroll performanceName="my-rides">
      <MyRidesPanel />
    </Screen>
  );
}
