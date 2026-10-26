import { Screen } from '@/components/layout/Screen';
import { OfferRidePanel } from '@/features/rides/OfferRidePanel';

export default function OfferRideScreen() {
  return (
    <Screen scroll performanceName="offer-ride">
      <OfferRidePanel />
    </Screen>
  );
}
