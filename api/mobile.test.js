import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isEligibleMobileMember,
  isMissingMobilityConfigError,
  normalizePhone,
  scopeCandidateRows,
  validateAuthContact,
  validateProfileInput,
  validateNativeLanguage,
  validateRideInput,
  validateSearchInput,
  validPhone,
} from './mobile.js';

test('missing mobility config is treated as optional for older schemas', () => {
  assert.equal(isMissingMobilityConfigError({ code: 'PGRST205' }), true);
  assert.equal(
    isMissingMobilityConfigError({
      code: 'PGRST999',
      message: "Could not find the table 'public.organization_mobility_config' in the schema cache",
    }),
    true,
  );
  assert.equal(
    isMissingMobilityConfigError({ code: 'PGRST999', message: 'Database unavailable' }),
    false,
  );
});

test('mobile access is limited to active members of active organizations', () => {
  const profile = { account_status: 'active', organization_id: 'org-1' };
  const organization = { id: 'org-1', status: 'active' };

  assert.equal(isEligibleMobileMember(profile, 'user', organization), true);
  assert.equal(isEligibleMobileMember(profile, 'moderator', organization), false);
  assert.equal(isEligibleMobileMember(profile, 'admin', organization), false);
  assert.equal(
    isEligibleMobileMember({ ...profile, organization_id: null }, 'user', organization),
    false,
  );
  assert.equal(
    isEligibleMobileMember(profile, 'user', { id: 'org-1', status: 'suspended' }),
    false,
  );
  assert.equal(
    isEligibleMobileMember({ ...profile, account_status: 'invited' }, 'user', organization),
    false,
  );
});

test('auth contact validation normalizes email and phone and rejects malformed input', () => {
  assert.deepEqual(validateAuthContact('email', ' Ada@Example.com '), {
    value: 'ada@example.com',
  });
  assert.deepEqual(validateAuthContact('phone', '(555) 123-4567'), { value: '+15551234567' });
  assert.equal(validPhone('555'), false);
  assert.equal(validateAuthContact('email', 'not-an-email').error, 'Enter a valid email address.');
  assert.equal(validateAuthContact('fax', '123').error, "Channel must be 'email' or 'phone'.");
  assert.equal(normalizePhone('+91 98765 43210'), '+919876543210');
});

test('profile validation accepts only editable fields and never treats account status as input', () => {
  const result = validateProfileInput({
    fullName: 'Asha Pilot',
    phone: '+15551234567',
    roleHint: 'driver',
    organizationId: '11111111-1111-4111-8111-111111111111',
    account_status: 'active',
  });

  assert.equal(result.error, undefined);
  assert.equal(result.value.accountStatus, undefined);
  assert.equal(result.value.roleHint, 'driver');
  assert.equal(
    validateProfileInput({ fullName: 'Asha', roleHint: 'admin' }).error !== undefined,
    true,
  );
});

test('native language must be one of the realtime translation languages', () => {
  assert.equal(validateNativeLanguage({ nativeLanguage: 'hi-IN' }).value, 'hi-IN');
  assert.equal(validateNativeLanguage({ nativeLanguage: ' hi-IN ' }).value, 'hi-IN');
  assert.equal(
    validateNativeLanguage({ nativeLanguage: 'fr-FR' }).error,
    'Choose a supported native language for realtime translation.',
  );
  assert.equal(validateNativeLanguage({}).error !== undefined, true);
});

test('ride and search validation enforces bounded route inputs', () => {
  const ride = validateRideInput({
    startLabel: 'Home',
    startLat: 30,
    startLng: 75,
    endLabel: 'MIET',
    endLat: 30.1,
    endLng: 75.1,
    departureTime: '2099-01-01T10:00:00.000Z',
    seatsAvailable: 2,
    isFree: true,
    direction: 'to_miet',
    driver_id: 'attacker-controlled',
    organization_id: 'attacker-controlled',
    status: 'completed',
  });
  assert.equal(ride.error, undefined);
  assert.equal(ride.value.driver_id, undefined);
  assert.equal(ride.value.organization_id, undefined);
  assert.equal(ride.value.status, undefined);

  const search = validateSearchInput({
    filters: {
      startLat: 30,
      startLng: 75,
      endLat: 30.1,
      endLng: 75.1,
      startRadiusKm: 10,
      endRadiusKm: 10,
      departureFrom: '2099-01-01T00:00:00.000Z',
      departureTo: null,
      sortBy: 'departure',
    },
    organizationId: 'attacker-controlled',
    direction: 'from_miet',
  });
  assert.equal(search.error, undefined);
  assert.equal(search.value.organizationId, undefined);
  assert.equal(search.value.direction, 'from_miet');
  assert.equal(
    validateSearchInput({ ...search.value, startRadiusKm: 501 }).error !== undefined,
    true,
  );
});

test('candidate rows keep the RPC tenant identity for the second-stage matcher', () => {
  const rows = scopeCandidateRows(
    [{ id: 'ride-1' }, { id: 'ride-2', organization_id: 'org-b' }],
    'org-a',
  );
  assert.equal(rows[0].organization_id, 'org-a');
  assert.equal(rows[1].organization_id, 'org-b');
});
