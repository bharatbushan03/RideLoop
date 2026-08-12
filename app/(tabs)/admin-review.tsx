import { Redirect } from 'expo-router';

import { Screen } from '@/components/layout/Screen';
import { LoadingState } from '@/components/ui/LoadingState';
import { AdminReviewPanel } from '@/features/verification/AdminReviewPanel';
import { useIsPilotAdmin } from '@/hooks/use-verification';
import { routes } from '@/constants/routes';

export default function AdminReviewScreen() {
  const { data: isAdmin, isLoading } = useIsPilotAdmin();

  if (isLoading) {
    return <LoadingState fullScreen message="Checking admin access…" />;
  }

  if (!isAdmin) {
    return <Redirect href={routes.profile} />;
  }

  return (
    <Screen scroll>
      <AdminReviewPanel />
    </Screen>
  );
}
