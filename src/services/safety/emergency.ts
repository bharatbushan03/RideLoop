/**
 * Modular emergency dispatch.
 *
 * GreenCommute never dials emergency numbers itself, and it never claims to. The
 * SOS flow in the Safety Center records an audited safety event and — when a
 * REGIONAL emergency-service integration is actually available — notifies the
 * user's configured emergency contacts.
 *
 * To add a regional integration later (e.g. an SMS gateway to a local PSAP,
 * a geofenced dispatch provider, or a national 112-style alerting service):
 *   1. Implement `EmergencyIntegration`.
 *   2. Register it with `registerEmergencyIntegration(...)`.
 * The UI renders `SosDispatchResult` verbatim, so whatever your integration
 * honestly reports is exactly what the user sees — no embellishment.
 */

import type { EmergencyContact } from '@/types/safety';

export interface SosDispatchInput {
  contacts: EmergencyContact[];
}

export interface SosDispatchResult {
  /** 'no_integration' = nothing was dispatched (the pilot default). */
  status: 'no_integration' | 'dispatched';
  channel: string;
  contactsNotified: number;
}

export interface EmergencyIntegration {
  readonly id: string;
  readonly name: string;
  /** Region this integration serves, e.g. 'us', 'eu', 'none'. */
  readonly region: string;
  dispatch(input: SosDispatchInput): Promise<SosDispatchResult>;
}

/**
 * Pilot default: records nothing beyond the server-side safety event. This is
 * the honest baseline — no channel, no messages, no calls.
 */
class LogOnlyEmergencyIntegration implements EmergencyIntegration {
  readonly id = 'log-only';
  readonly name = 'No emergency-service integration';
  readonly region = 'none';

  async dispatch(_input: SosDispatchInput): Promise<SosDispatchResult> {
    return { status: 'no_integration', channel: 'none', contactsNotified: 0 };
  }
}

const emergencyIntegrations: EmergencyIntegration[] = [new LogOnlyEmergencyIntegration()];

/** Register a regional integration (called at app startup once available). */
export function registerEmergencyIntegration(integration: EmergencyIntegration): void {
  emergencyIntegrations.unshift(integration);
}

export function getEmergencyIntegration(): EmergencyIntegration {
  return emergencyIntegrations[0] ?? new LogOnlyEmergencyIntegration();
}
