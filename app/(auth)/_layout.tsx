import { Redirect, Stack } from 'expo-router';

import { LoadingState } from '@/components/ui/LoadingState';
import { routes } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';

export default function AuthLayout() {
  const { isLoading, isAuthenticated, isProfileComplete } = useAuth();

  if (isLoading) {
    return <LoadingState fullScreen message="Restoring session…" />;
  }

  if (isAuthenticated && isProfileComplete) {
    return <Redirect href={routes.tabs} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: 'Back',
      }}
    >
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
      <Stack.Screen name="enter-otp" options={{ title: 'Enter code' }} />
      <Stack.Screen name="create-profile" options={{ title: 'Create profile', headerBackVisible: false }} />
    </Stack>
  );
}
