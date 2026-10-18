import assert from 'node:assert/strict';
import test from 'node:test';

import { invitationStillOpen, normalizeEmail, validEmail } from './members.js';

test('invitation stays open only while pending and unexpired', () => {
  const now = new Date('2026-10-17T00:00:00Z');
  assert.equal(invitationStillOpen({ status: 'pending', uses: 0, max_uses: 1 }, now), true);
  assert.equal(
    invitationStillOpen(
      { status: 'pending', uses: 0, max_uses: 1, expires_at: '2026-10-16T00:00:00Z' },
      now,
    ),
    false,
  );
  assert.equal(invitationStillOpen({ status: 'used', uses: 1, max_uses: 1 }, now), false);
});

test('email normalization', () => {
  assert.equal(normalizeEmail('  Ada@Example.com '), 'ada@example.com');
  assert.equal(validEmail('ada@example.com'), true);
  assert.equal(validEmail('not-an-email'), false);
});
