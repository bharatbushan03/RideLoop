import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { azurePathFromRequest, sanitizeAzureParams, validTile } from './maps-gateway.js';
import { prepareSupabaseProxy, PUBLIC_SUPABASE_KEY } from './supabase-gateway.js';

function jwt(role) {
  const payload = Buffer.from(JSON.stringify({ role })).toString('base64url');
  return `e30.${payload}.sig`;
}

describe('supabase gateway', () => {
  it('replaces the public client key and keeps a user session', () => {
    const user = jwt('authenticated');
    const prepared = prepareSupabaseProxy({
      headers: { authorization: `Bearer ${user}`, apikey: PUBLIC_SUPABASE_KEY, cookie: 'a=b', host: 'evil' },
      originalUrl: '/rest/v1/rides?select=id',
      anonKey: 'server-anon',
      serviceKey: 'server-service',
    });
    assert.equal(prepared.blocked, false);
    assert.equal(prepared.headers.authorization, `Bearer ${user}`);
    assert.equal(prepared.headers.apikey, 'server-anon');
    assert.equal(prepared.headers.cookie, undefined);
    assert.equal(prepared.headers.host, undefined);
    assert.equal(prepared.path.includes('subscription-key'), false);
  });

  it('injects the server anon key for logged-out clients and realtime', () => {
    const prepared = prepareSupabaseProxy({
      headers: { authorization: `Bearer ${PUBLIC_SUPABASE_KEY}`, apikey: 'client-supplied' },
      originalUrl: '/realtime/v1/websocket?apikey=client-supplied&vsn=1.0.0',
      anonKey: 'server-anon',
      serviceKey: 'server-service',
    });
    assert.equal(prepared.headers.authorization, 'Bearer server-anon');
    assert.equal(prepared.headers.apikey, 'server-anon');
    assert.equal(prepared.path.includes('apikey=server-anon'), true);
    assert.equal(prepared.path.includes('client-supplied'), false);
  });

  it('rejects a service-role credential in the header or query', () => {
    const header = prepareSupabaseProxy({
      headers: { authorization: `Bearer ${jwt('service_role')}`, apikey: PUBLIC_SUPABASE_KEY },
      originalUrl: '/rest/v1/profiles',
      anonKey: 'server-anon',
      serviceKey: 'server-service',
    });
    const query = prepareSupabaseProxy({
      headers: { authorization: `Bearer ${PUBLIC_SUPABASE_KEY}` },
      originalUrl: '/auth/v1/token?apikey=server-service',
      anonKey: 'server-anon',
      serviceKey: 'server-service',
    });
    assert.equal(header.blocked, true);
    assert.equal(query.blocked, true);
  });

  it('rejects paths that leave the supabase prefixes', () => {
    const escaped = prepareSupabaseProxy({
      headers: {},
      originalUrl: '/rest/v1/../../api/admin',
      anonKey: 'server-anon',
      serviceKey: 'server-service',
    });
    assert.equal(escaped.blocked, true);
  });
});

describe('maps gateway', () => {
  it('allows only search, reverse, and route calls', () => {
    assert.equal(azurePathFromRequest('/api/maps/azure/search/fuzzy/json?query=campus'), '/search/fuzzy/json');
    assert.equal(azurePathFromRequest('/api/maps/azure/map/tile'), null);
    assert.equal(azurePathFromRequest('/api/maps/azure/search/fuzzy/json/../tile'), null);
  });

  it('drops a client subscription key and keeps a bounded search', () => {
    const params = sanitizeAzureParams({
      query: 'campus',
      limit: '5',
      'subscription-key': 'should-not-pass',
      apiKey: 'should-not-pass',
    });
    assert.deepEqual(params, { query: 'campus', limit: '5' });
    assert.equal(JSON.stringify(params).includes('should-not-pass'), false);
  });

  it('keeps route guidance parameters and drops unknown instruction types', () => {
    const params = sanitizeAzureParams({
      query: '32.7,74.8:32.8,74.9',
      travelMode: 'car',
      instructionsType: 'text',
      routeRepresentation: 'polyline',
      'subscription-key': 'should-not-pass',
    });
    assert.deepEqual(params, {
      query: '32.7,74.8:32.8,74.9',
      travelMode: 'car',
      instructionsType: 'text',
      routeRepresentation: 'polyline',
    });
    assert.equal(sanitizeAzureParams({ instructionsType: '<script>' }).instructionsType, undefined);
    assert.equal(sanitizeAzureParams({ routeRepresentation: 'everything' }).routeRepresentation, undefined);
  });

  it('rejects tile coordinates outside the zoom grid', () => {
    assert.equal(validTile(0, 0, 0), true);
    assert.equal(validTile(2, 4, 0), false);
    assert.equal(validTile(1.5, 0, 0), false);
  });
});
