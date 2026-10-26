import { Screen } from '@/components/layout/Screen';
import { FindRidePanel } from '@/features/rides/FindRidePanel';

export default function FindRideScreen() {
  return (
    <Screen scroll performanceName="find-ride">
      <FindRidePanel />
    </Screen>
  );
}
