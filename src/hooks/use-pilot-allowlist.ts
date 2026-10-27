import { usePilotAccess, usePilotConfigFlags, usePilotMode } from '@/hooks/use-pilot';
import type { PilotFlagKey } from '@/types/pilot';

/**
 * Pilot allowlist / feature flag gating hooks.
 *
 * Everything is server-validated and fail-closed: while the server responses
 * are loading (or erroring) every gate reports "no access". The client never
 * decides membership — it only mirrors what the database enforces.
 */

export type PilotFeature =
  | 'payments'
  | 'chat'
  | 'public_signup'
  | 'id_verification'
  | 'driver_verification'
  | 'vehicle_verification'
  | 'insurance_verification';

const FEATURE_TO_FLAG: Record<PilotFeature, PilotFlagKey> = {
  payments: 'ENABLE_PAYMENTS',
  chat: 'ENABLE_CHAT',
  public_signup: 'ENABLE_PUBLIC_SIGNUP',
  id_verification: 'REQUIRE_ID_VERIFICATION',
  driver_verification: 'REQUIRE_DRIVER_VERIFICATION',
  vehicle_verification: 'REQUIRE_VEHICLE_VERIFICATION',
  insurance_verification: 'REQUIRE_INSURANCE_VERIFICATION',
};

const FLAG_DEFAULTS: Record<PilotFlagKey, boolean> = {
  REQUIRE_ID_VERIFICATION: true,
  REQUIRE_DRIVER_VERIFICATION: true,
  REQUIRE_VEHICLE_VERIFICATION: false,
  REQUIRE_INSURANCE_VERIFICATION: false,
  ENABLE_PAYMENTS: false,
  ENABLE_CHAT: false,
  ENABLE_PUBLIC_SIGNUP: false,
};

export function usePilotAllowlist(userId?: string) {
  const { isPilot } = usePilotAccess(userId);
  const pilotMode = usePilotMode();
  const { data: flags = [] } = usePilotConfigFlags();

  const flagMap = new Map(flags.map((f) => [f.key, f.value]));

  const isFeatureEnabled = (feature: PilotFeature): boolean => {
    if (feature === 'driver_verification') {
      return true;
    }
    const key = FEATURE_TO_FLAG[feature];
    if (!key) {
      return false;
    }
    return flagMap.get(key) ?? FLAG_DEFAULTS[key];
  };

  return {
    isPilot,
    pilotMode,
    /** Deprecated: the allowlist is derived from approved accounts; kept for API compatibility. */
    pilotAllowlist: [] as string[],
    isFeatureEnabled,
    isUserPilotAllowed: (checkId?: string): boolean => isPilot && (!checkId || checkId === userId),
  };
}

/** Convenient checker: can this user create rides? */
export function useCanCreateRides() {
  const { isPilot, isFeatureEnabled } = usePilotAllowlist();

  return {
    canCreate: isPilot && isFeatureEnabled('driver_verification'),
    isPilot,
    isFeatureEnabled,
  };
}

/** Convenient checker: can this user access payments? */
export function useCanAccessPayments() {
  const { isPilot, isFeatureEnabled } = usePilotAllowlist();

  return {
    canAccess: isPilot && isFeatureEnabled('payments'),
    isPilot,
    isFeatureEnabled,
  };
}

/** Convenient checker: can this user access chat? */
export function useCanAccessChat() {
  const { isPilot, isFeatureEnabled } = usePilotAllowlist();

  return {
    canAccess: isPilot && isFeatureEnabled('chat'),
    isPilot,
    isFeatureEnabled,
  };
}

/** Convenient checker: can this user sign up publicly? */
export function useCanPublicSignup() {
  const { isPilot, isFeatureEnabled } = usePilotAllowlist();

  return {
    canSignup: isPilot && isFeatureEnabled('public_signup'),
    isPilot,
    isFeatureEnabled,
  };
}

/** Get current pilot mode string */
export function usePilotModeFromAllowlist(): 'allowlist' | 'open' | 'closed' {
  return usePilotMode();
}

/** Deprecated: allowlist membership now derives from approved accounts. */
export function usePilotAllowlistIds(): string[] {
  return [];
}
