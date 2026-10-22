import assert from 'node:assert/strict';
import test from 'node:test';

import { orgAdminRegisterUrl } from './mail.js';
import {
  adminLoginAllowed,
  completeOrgAdminPassword,
  invitationStillOpen,
  normalizeEmail,
  validEmail,
  validPhone,
} from './members.js';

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
  assert.equal(validPhone('+91 98765 43210'), true);
  assert.equal(validPhone('123'), false);
});

test('organization admin registration link carries the email and a one-time token', () => {
  process.env.WEB_APP_URL = 'https://admin.example.com';
  const url = new URL(orgAdminRegisterUrl('admin@example.com', 'token-value'));
  assert.equal(url.origin + url.pathname, 'https://admin.example.com/organization/register');
  assert.equal(url.searchParams.get('email'), 'admin@example.com');
  assert.equal(url.searchParams.get('token'), 'token-value');
});

test('a short organization-admin registration token is rejected before any account lookup', async () => {
  const result = await completeOrgAdminPassword({}, 'admin@example.com', 'too-short', 'password123');
  assert.equal(result.status, 400);
  assert.match(result.error, /not valid/);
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
