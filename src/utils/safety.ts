import { isValidPhone, normalizePhoneInput } from '@/utils/phone';
import type {
  ContactDraftErrors,
  EmergencyContact,
  EmergencyContactDraft,
  SosResult,
  TripSafetyContext,
} from '@/types/safety';
import { MAX_EMERGENCY_CONTACTS } from '@/types/safety';
import { formatDepartureTime, rideStatusLabel } from '@/utils/rides';

export function normalizeContactName(input: string): string | null {
  const trimmed = input.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeContactPhone(input: string): string | null {
  const normalized = normalizePhoneInput(input.trim());
  return normalized.length > 0 ? normalized : null;
}

export function normalizeRelationship(input: string): string | null {
  const trimmed = input.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateContactDraft(draft: EmergencyContactDraft): ContactDraftErrors {
  const errors: ContactDraftErrors = {};
  if (!normalizeContactName(draft.fullName)) {
    errors.fullName = 'Enter a name for this contact.';
  }
  const phone = normalizeContactPhone(draft.phone);
  if (!phone) {
    errors.phone = 'Enter a phone number.';
  } else if (!isValidPhone(phone)) {
    errors.phone = 'Enter a valid phone number.';
  }
  return errors;
}

export function canAddContact(contacts: EmergencyContact[]): boolean {
  return contacts.length < MAX_EMERGENCY_CONTACTS;
}

/** Honest, pilot-accurate description of what the SOS flow actually does. */
export const SOS_WORKFLOW_STEPS: string[] = [
  'GREENCOMMUTE records a safety event with the current time, and your ride details when you start SOS from an active trip.',
  'The event is added to your private safety log and can be reviewed later.',
  'This pilot build has no emergency-service integration: it does not call any emergency number, send any message, or notify your emergency contacts automatically.',
  'Your emergency contacts are only notified when a regional integration is actually available and has been enabled for your region.',
  'If you need help right now, contact your local emergency services directly using their number in your region.',
];

/** Shown at the top of the Safety Center and in the SOS flow. */
export const SAFETY_DISCLAIMER =
  'GREENCOMMUTE is a carpool-matching app in a closed pilot — not an emergency, dispatch, or transportation service. The Safety Center helps you prepare and document, but you remain responsible for your own safety. In an emergency, contact your local emergency services directly.';

export const SAFETY_INFORMATION_ITEMS: string[] = [
  'Account verification: registered drivers and riders carry a "Verified" badge on ride cards. Complete the two offer-ride document reviews before publishing a ride.',
  'Contact privacy: phone and email are shared only between accepted participants on a ride — never on cards or search results.',
  'Payments: GREENCOMMUTE does not process payments. Paying outside the app (in cash or transfers) is at your own risk.',
  'Reporting: file a report for anything unsafe or uncomfortable. Pilot admins review every report.',
  'Blocking: blocking is mutual — blocked users disappear from your search and cannot contact you.',
  'Plan ahead: let an emergency contact know when you travel. Keep your emergency contact details up to date here.',
];

export function sosResultMessage(result: SosResult): string {
  if (result.dispatch.status === 'dispatched') {
    return (
      `SOS event #${result.eventId.slice(0, 8)} recorded, and ${result.dispatch.contactsNotified} ` +
      `of your ${result.contactsConfigured} emergency contact(s) were notified via ` +
      `${result.dispatch.channel}.`
    );
  }
  return (
    `SOS event #${result.eventId.slice(0, 8)} was recorded in your private safety log. ` +
    `No emergency services were contacted, and your ${result.contactsConfigured} ` +
    `configured emergency contact(s) were not messaged — this pilot build has no ` +
    `emergency-service integration. If you need help, contact your local emergency ` +
    `services directly.`
  );
}

/** Share text for a trip — public info only (no phones, no plates). */
export function buildTripShareText(context: TripSafetyContext): string {
  const lines = [
    'Trip on GREENCOMMUTE (closed pilot)',
    `Route: ${context.route}`,
    `Departure: ${formatDepartureTime(context.departureTime)}`,
    `Status: ${rideStatusLabel(context.rideStatus)}`,
  ];
  if (context.driver.fullName) {
    lines.push(`Driver: ${context.driver.fullName}`);
  }
  lines.push('Share your trip with someone you trust.');
  return lines.join('\n');
}
