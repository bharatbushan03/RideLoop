import { Redirect, useRouter } from 'expo-router';

import { Screen } from '@/components/layout/Screen';
import { WelcomePanel } from '@/features/auth/WelcomePanel';
import { useAppStore } from '@/stores/app-store';

export default function IndexScreen() {
  const router = useRouter();
  const hasSeenWelcome = useAppStore((state) => state.hasSeenWelcome);

  if (hasSeenWelcome) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <Screen scroll>
      <WelcomePanel
        onContinue={() => {
          router.replace('/(tabs)');
        }}
      />
    </Screen>
  );
}
