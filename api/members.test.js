import assert from 'node:assert/strict';
import test from 'node:test';

import { orgAdminRegisterUrl } from './mail.js';
import {
  adminLoginAllowed,
  completeOrgAdminPassword,
  createMembersBulk,
  invitationStillOpen,
  MAX_BULK_MEMBERS,
  normalizeEmail,
  normalizeBulkMembers,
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

test('bulk member rows normalize defaults and reject duplicate or invalid entries', () => {
  const result = normalizeBulkMembers([
    {
      full_name: ' Ada Pilot ',
      email: 'ADA@example.com',
      phone: '+1 555 123 4567',
    },
    {
      full_name: 'Another Pilot',
      email: 'ada@example.com',
      phone: '123',
      role_hint: 'pilot',
    },
  ]);

  assert.equal(result.invalidRows.length, 2);
  assert.equal(result.rows[0].full_name, 'Ada Pilot');
  assert.equal(result.rows[0].email, 'ada@example.com');
  assert.equal(result.rows[0].role_hint, 'rider');
  assert.match(result.rows[0].errors.join(' '), /more than once/);
  assert.match(result.rows[1].errors.join(' '), /mobile number/);
  assert.match(result.rows[1].errors.join(' '), /rider, driver, or both/);
});

test('bulk member rows enforce the batch limit', () => {
  const result = normalizeBulkMembers(
    Array.from({ length: MAX_BULK_MEMBERS + 1 }, (_, index) => ({
      full_name: `Pilot ${index}`,
      email: `pilot-${index}@example.com`,
      phone: '+1 555 123 4567',
    })),
  );

  assert.equal(result.status, 400);
  assert.match(result.error, new RegExp(`up to ${MAX_BULK_MEMBERS}`));
});

test('bulk invitations require one organization and cannot cross a moderator scope', async () => {
  const members = [{ full_name: 'Ada Pilot', email: 'ada@example.com', phone: '+1 555 123 4567' }];
  const missingOrganization = await createMembersBulk(
    {},
    { role: 'moderator', organizationId: null },
    { members },
  );
  assert.equal(missingOrganization.status, 400);
  assert.match(missingOrganization.error, /Organization is required/);

  const outsideOrganization = await createMembersBulk(
    {},
    { role: 'moderator', organizationId: 'org-a' },
    { organization_id: 'org-b', members },
  );
  assert.equal(outsideOrganization.status, 403);
  assert.match(outsideOrganization.error, /only invite members to your organization/);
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
