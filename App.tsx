import { useEffect } from 'react';
import { Linking, StyleSheet, StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import SplashScreen from 'react-native-splash-screen';

import { RootNavigator } from '@/navigation';
import { AppProviders } from '@/lib/providers';
import { completeOAuthSignIn, OAUTH_CALLBACK_URL } from '@/services/auth';
import { performanceEvent, performanceNow } from '@/lib/performance';

const appModuleLoadedAt = performanceNow();
performanceEvent('app.module_loaded');

export default function App() {
  useEffect(() => {
    SplashScreen.hide();
    void import('@/navigation/TabNavigator');
    const task = setTimeout(() => {
      performanceEvent('app.ready', {
        startupMs: Number((performanceNow() - appModuleLoadedAt).toFixed(1)),
      });
    }, 0);
    return () => clearTimeout(task);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const handleCallback = async (url: string | null | undefined) => {
      if (!url || !url.startsWith(OAUTH_CALLBACK_URL)) {
        return;
      }
      const result = await completeOAuthSignIn(url);
      if (!cancelled && !result.ok) {
        console.warn('OAuth sign-in failed:', result.error.message);
      }
    };

    const subscription = Linking.addEventListener('url', (event) => {
      void handleCallback(event.url);
    });

    void Linking.getInitialURL().then(handleCallback);

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppProviders>
          <StatusBar barStyle="dark-content" />
          <RootNavigator />
        </AppProviders>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
