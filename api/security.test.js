import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { assessInvitationRedeem } from './members.js';
import {
  adminOpenAccessEnabled,
  corsOriginDelegate,
  createRateLimiter,
  driverDocumentPath,
  escapeIlike,
  forwardedProxyHeaders,
  safeClientMessage,
  securityHeaders,
  sessionTokens,
} from './security.js';

const openInvite = {
  status: 'pending',
  email: 'rider@example.com',
  expires_at: null,
  uses: 0,
  max_uses: 1,
};

describe('invitation redemption', () => {
  it('accepts a pending invite for its email', () => {
    const result = assessInvitationRedeem(openInvite, 'rider@example.com', null);
    assert.equal(result.ok, true);
  });

  it('rejects a used invite so the code cannot mint another session', () => {
    const result = assessInvitationRedeem(
      { ...openInvite, status: 'used', uses: 1 },
      'rider@example.com',
      { account_status: 'active' },
    );
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  });

  it('rejects an unbound code for an account that already exists', () => {
    const result = assessInvitationRedeem(
      { ...openInvite, email: null },
      'admin@example.com',
      { account_status: 'active' },
    );
    assert.equal(result.ok, false);
  });

  it('uses the same error for a wrong email and a missing invite', () => {
    const wrong = assessInvitationRedeem(openInvite, 'other@example.com', null);
    const missing = assessInvitationRedeem(null, 'other@example.com', null);
    assert.equal(wrong.error, missing.error);
  });
});

describe('query safety', () => {
  it('escapes ilike wildcards in email lookups', () => {
    assert.equal(escapeIlike('%@example.com'), '\\%@example.com');
    assert.equal(escapeIlike('a_b@example.com'), 'a\\_b@example.com');
  });
});

describe('auth responses and admin bypass', () => {
  it('returns only session tokens', () => {
    const session = sessionTokens({
      access_token: 'access',
      refresh_token: 'refresh',
      user: { email: 'secret@example.com' },
    });
    assert.deepEqual(session, { access_token: 'access', refresh_token: 'refresh' });
  });

  it('enables the admin bypass only in development', () => {
    assert.equal(
      adminOpenAccessEnabled({ ADMIN_OPEN_ACCESS: 'true', NODE_ENV: 'development' }),
      true,
    );
    assert.equal(
      adminOpenAccessEnabled({ ADMIN_OPEN_ACCESS: 'true', NODE_ENV: 'production' }),
      false,
    );
    assert.equal(
      adminOpenAccessEnabled({ ADMIN_OPEN_ACCESS: 'true', NODE_ENV: undefined }),
      false,
    );
  });
});

describe('client errors', () => {
  it('hides database internals', () => {
    assert.equal(
      safeClientMessage('relation "profiles" does not exist'),
      'Request failed.',
    );
    assert.equal(safeClientMessage('Enter a valid email address.'), 'Enter a valid email address.');
  });
});

describe('documents', () => {
  it('extracts a storage path and rejects traversal', () => {
    const url =
      'https://example.supabase.co/storage/v1/object/sign/driver-documents/11111111-1111-1111-1111-111111111111/vehicle_front_1.jpg?token=abc';
    assert.equal(
      driverDocumentPath(url),
      '11111111-1111-1111-1111-111111111111/vehicle_front_1.jpg',
    );
    assert.equal(
      driverDocumentPath('11111111-1111-1111-1111-111111111111/../../secrets.txt'),
      null,
    );
    assert.equal(driverDocumentPath('https://evil.example/driver-documents/not-a-uuid/file.jpg'), null);
  });
});

describe('proxy and cors', () => {
  it('refuses to forward the service-role key', () => {
    const result = forwardedProxyHeaders(
      { authorization: 'Bearer service-key', cookie: 'session=1', host: 'evil.example' },
      'service-key',
    );
    assert.equal(result.blocked, true);
  });

  it('drops cookies and the host header when the proxy is explicitly enabled', () => {
    const result = forwardedProxyHeaders(
      { authorization: 'Bearer anon', cookie: 'session=1', host: 'evil.example', apikey: 'anon' },
      'service-key',
    );
    assert.equal(result.blocked, false);
    assert.equal(result.headers.cookie, undefined);
    assert.equal(result.headers.host, undefined);
    assert.equal(result.headers.authorization, 'Bearer anon');
  });

  it('allows configured browser origins and denies the rest in production', () => {
    const resolve = corsOriginDelegate(['https://admin.example.com'], { production: true });
    resolve('https://admin.example.com', (_error, allowed) => assert.equal(allowed, true));
    resolve('https://evil.example', (_error, allowed) => assert.equal(allowed, false));
    resolve('http://localhost:5173', (_error, allowed) => assert.equal(allowed, false));
    resolve(undefined, (_error, allowed) => assert.equal(allowed, true));
  });
});

describe('rate limiting', () => {
  it('blocks the 11th auth attempt from the same client', () => {
    const limit = createRateLimiter({ limit: 10, windowMs: 60_000, name: 'auth-test' });
    const req = { ip: '203.0.113.5' };
    let status = 0;
    const res = {
      headers: {},
      setHeader(name, value) {
        this.headers[name] = value;
      },
      status(code) {
        status = code;
        return this;
      },
      json() {
        return this;
      },
    };
    for (let attempt = 0; attempt < 10; attempt += 1) {
      let called = false;
      limit(req, res, () => {
        called = true;
      });
      assert.equal(called, true);
    }
    let blockedNext = false;
    limit(req, res, () => {
      blockedNext = true;
    });
    assert.equal(blockedNext, false);
    assert.equal(status, 429);
    assert.ok(res.headers['Retry-After']);
  });
});

describe('security headers', () => {
  it('sets nosniff, frame denial, and a locked-down content security policy', () => {
    const headers = {};
    const res = {
      setHeader(name, value) {
        headers[name] = value;
      },
    };
    let called = false;
    securityHeaders({}, res, () => {
      called = true;
    });
    assert.equal(called, true);
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
    assert.equal(headers['X-Frame-Options'], 'DENY');
    assert.match(headers['Content-Security-Policy'], /frame-ancestors 'none'/);
  });
});

describe('database migration', () => {
  const sql = readFileSync(
    new URL('../supabase/migrations/20261101161511_security_hardening.sql', import.meta.url),
    'utf8',
  );

  it('removes the cross-organization ride policy and public document bucket', () => {
    assert.match(sql, /drop policy if exists rides_select_eligible on public\.rides/);
    assert.match(sql, /p_organization_filter is ignored|Organization scope is always applied/);
    assert.match(sql, /set public = false/);
    assert.match(sql, /drop policy if exists profiles_select_own_org/);
    assert.match(sql, /new\.account_status := 'invited'/);
  });
});
