import { useRouter } from 'expo-router';

import { Screen } from '@/components/layout/Screen';
import { VerificationPanel } from '@/features/verification/VerificationPanel';
import { useIsPilotAdmin } from '@/hooks/use-verification';
import { routes } from '@/constants/routes';

export default function VerificationScreen() {
  const router = useRouter();
  const { data: isAdmin } = useIsPilotAdmin();

  return (
    <Screen scroll>
      <VerificationPanel
        showAdminLink={Boolean(isAdmin)}
        onOpenAdmin={() => router.push(routes.adminReview)}
      />
    </Screen>
  );
}
