import assert from 'node:assert/strict';
import test from 'node:test';

import { cancellationDecision, reliabilitySummary } from './lifecycle.js';

test('cancellation policy exposes near-departure state without imposing penalties', () => {
  const result = cancellationDecision({
    actor: 'rider',
    rideStatus: 'active',
    departureTime: '2026-12-01T10:30:00.000Z',
    now: new Date('2026-12-01T10:00:00.000Z'),
    policy: { noticeMinutes: 60, version: 'org-policy-v2' },
  });
  assert.equal(result.allowed, true);
  assert.equal(result.nearDeparture, true);
  assert.equal(result.policyVersion, 'org-policy-v2');
});

test('new users have no reliability penalty and verified events gain confidence gradually', () => {
  assert.deepEqual(reliabilitySummary([]), { score: null, confidence: 0, sampleSize: 0, newUser: true });
  const result = reliabilitySummary([
    { verified: true, outcome: 'completed' },
    { verified: true, outcome: 'confirmed_no_show' },
  ]);
  assert.equal(result.sampleSize, 2);
  assert.ok(result.confidence < 1);
  assert.ok(result.score > 0.5);
});
