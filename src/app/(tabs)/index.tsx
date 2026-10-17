import { Screen } from '@/components/layout/Screen';
import { HomeOverview } from '@/features/home/HomeOverview';

export default function HomeScreen() {
  return (
    <Screen scroll>
      <HomeOverview />
    </Screen>
  );
}
