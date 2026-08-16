import { useEffect, useState } from 'react';
import { Linking, StyleSheet, StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import SplashScreen from 'react-native-splash-screen';

import { RootNavigator } from '@/src/navigation';
import { AppProviders } from '@/lib/providers';
import { colors } from '@/constants/colors';
import { completeOAuthSignIn, OAUTH_CALLBACK_URL } from '@/services/auth';

export default function App() {
  const [fontsLoaded, setFontsLoaded] = useState(false);

  useEffect(() => {
    // Load custom fonts here if needed
    // For now, we'll use system fonts
    setFontsLoaded(true);
    SplashScreen.hide();
  }, []);

  useEffect(() => {
    let cancelled = false;

    const handleCallback = async (url: string | null) => {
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

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppProviders>
          <StatusBar barStyle="dark-content" backgroundColor={colors.surface.background} />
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
