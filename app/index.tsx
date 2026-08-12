import { Redirect } from 'expo-router';

import { LoadingState } from '@/components/ui/LoadingState';
import { routes } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';

export default function IndexScreen() {
  const { isLoading, isAuthenticated, isProfileComplete } = useAuth();

  if (isLoading) {
    return <LoadingState fullScreen message="Starting RideLoop…" />;
  }

  if (!isAuthenticated) {
    return <Redirect href={routes.welcome} />;
  }

  if (!isProfileComplete) {
    return <Redirect href={routes.createProfile} />;
  }

  return <Redirect href={routes.tabs} />;
}
