import { Screen } from '@/components/layout/Screen';
import { HomeOverview } from '@/features/home/HomeOverview';

export default function HomeScreen() {
  return (
    <Screen scroll performanceName="home">
      <HomeOverview />
    </Screen>
  );
}
