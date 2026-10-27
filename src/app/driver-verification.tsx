import { Screen } from '@/components/layout/Screen';
import { DriverVerificationPanel } from '@/features/verification/DriverVerificationPanel';

export default function DriverVerificationScreen() {
  return (
    <Screen scroll>
      <DriverVerificationPanel />
    </Screen>
  );
}
