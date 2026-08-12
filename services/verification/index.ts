import type { IdentityVerificationProvider } from '@/services/verification/types';
import type { VerificationProvider } from '@/types/verification';

import { manualVerificationProvider } from '@/services/verification/manual-provider';

/**
 * Future: register HyperVergeProvider, OnfidoProvider, etc.
 * Selected via env EXPO_PUBLIC_VERIFICATION_PROVIDER in production.
 */
const providers: Record<VerificationProvider, IdentityVerificationProvider> = {
  manual: manualVerificationProvider,
  hyperverge: manualVerificationProvider, // placeholder until real integration
  onfido: manualVerificationProvider,
  regional: manualVerificationProvider,
};

export function getVerificationProvider(
  name: VerificationProvider = 'manual',
): IdentityVerificationProvider {
  return providers[name] ?? manualVerificationProvider;
}

export { manualVerificationProvider };
