import assert from 'node:assert/strict';
import test from 'node:test';

import { adminLoginAllowed, invitationStillOpen, normalizeEmail, validEmail } from './members.js';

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

test('admin login requires an existing platform or organization-admin role', async () => {
  const client = {
    from(table) {
      if (table === 'profiles') {
        return {
          select() {
            return {
              ilike() {
                return {
                  limit: async () => ({
                    data: [{ id: 'user-1', account_status: 'invited' }],
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({ data: { role: 'moderator' }, error: null }),
              };
            },
          };
        },
      };
    },
  };

  assert.equal(await adminLoginAllowed(client, 'org-admin@example.com'), true);
});
