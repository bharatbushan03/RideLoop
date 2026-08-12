import { Redirect } from 'expo-router';

import { routes } from '@/constants/routes';

export default function LegacyAccountRedirect() {
  return <Redirect href={routes.profile} />;
}
