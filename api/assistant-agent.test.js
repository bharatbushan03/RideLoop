import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { createRideAgent } from './assistant-agent.js';
import { agentScore, normalizeAgentWeights, rankAgentRides } from './assistant-rank.js';
import { createSessionStore } from './assistant-session.js';
import { createAzureAssistant, validateChatInput } from './azure-openai.js';
import { createAssistantHandler } from './chatbot.js';
import { AiError } from './ai-common.js';

const NOW = new Date('2026-10-30T12:00:00.000Z');
const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';
const RIDE_A = '44444444-4444-4444-8444-444444444444';
const RIDE_B = '55555555-5555-4555-8555-555555555555';

function ride(overrides = {}) {
  return {
    id: RIDE_A,
    driver_id: 'driver-1',
    organization_id: ORG,
    status: 'active',
    seats_available: 2,
    direction: 'to_miet',
    start_lat: 32.731,
    start_lng: 74.861,
    end_lat: 32.801,
    end_lng: 74.871,
    start_label: 'Gandhi Nagar',
    end_label: 'MIET',
    departure_time: '2026-10-31T03:00:00.000Z',
    is_free: false,
    price_per_km: 8,
    vehicle_category: 'car',
    vehicle_plate: 'SECRET-PLATE',
    ...overrides,
  };
}

function user() {
  return {
    id: USER,
    staffRole: 'user',
    profile: {
      organization_id: ORG,
      full_name: 'Asha',
      phone: '9999999999',
      email: 'asha@example.com',
      account_status: 'active',
    },
    client: {},
  };
}

function world(rows = [ride(), ride({ id: RIDE_B, driver_id: 'driver-2', start_lat: 32.8, start_lng: 74.95, price_per_km: 4, seats_available: 1 })]) {
  const calls = { search: 0, request: [], cancel: [] };
  const state = { seats: null, status: 'active', existing: null, requestError: null };
  const data = {
    async pilotAllowed() { return true; },
    async organization() {
      return { id: ORG, name: 'MIET', transportHub: 'MIET', timezone: 'Asia/Kolkata', assistantWeights: null, allowedVehicleCategories: ['car'] };
    },
    async searchRides() {
      calls.search += 1;
      return rows;
    },
    async drivers() {
      return new Map([
        ['driver-1', { id: 'driver-1', full_name: 'Rahul', rating_avg: 4.8, rating_count: 12, identity_verified: true, phone: '8888888888' }],
        ['driver-2', { id: 'driver-2', full_name: 'Neha', rating_avg: 4.2, rating_count: 3, identity_verified: false }],
      ]);
    },
    async loadRide(id) {
      const found = rows.find((item) => item.id === id) || ride({ id });
      return { ...found, seats_available: state.seats ?? found.seats_available, status: state.status };
    },
    async findActiveRequest() { return state.existing; },
    async requestRide(id) {
      calls.request.push(id);
      if (state.requestError) throw state.requestError;
      return { id: 'request-1', ride_id: id, rider_id: USER, status: 'pending' };
    },
    async listRequests() { return state.requests || []; },
    async cancelRequest(id) {
      calls.cancel.push(id);
      return { id, status: 'cancelled' };
    },
  };
  const agent = createRideAgent({
    geocode: {
      isConfigured: () => false,
      async geocode(query) {
        const table = {
          miet: { latitude: 32.8, longitude: 74.87, label: 'MIET' },
          'gandhi nagar': { latitude: 32.73, longitude: 74.86, label: 'Gandhi Nagar' },
          'jammu university': { latitude: 32.72, longitude: 74.85, label: 'Jammu University' },
          'railway station': { latitude: 32.71, longitude: 74.86, label: 'Jammu Railway Station' },
        };
        return table[query.toLowerCase()] ?? null;
      },
    },
    sessionStore: createSessionStore({ now: () => NOW.getTime() }),
    dataFor: () => data,
    completeChat: null,
    now: () => NOW,
    log: () => {},
  });
  return { agent, calls, state, data };
}

function input(message, extra = {}) {
  return { message, history: [], includeRideStatus: false, timezone: 'Asia/Kolkata', sessionGeneration: 0, ...extra };
}

test('ranking prefers the closer ride and drops unavailable ones', () => {
  const request = {
    startLat: 32.73, startLng: 74.86, endLat: 32.8, endLng: 74.87,
    startRadiusKm: 15, endRadiusKm: 15,
    departureFrom: '2026-10-30T23:30:00.000Z', departureTo: '2026-10-31T06:30:00.000Z',
    flexibilityMinutes: 390, organizationConfig: { allowed_vehicle_categories: ['car'] },
  };
  const drivers = new Map([['driver-1', { identity_verified: true, rating_avg: 5, rating_count: 4, account_status: 'active' }]]);
  const ranked = rankAgentRides({
    request,
    rides: [
      ride(),
      ride({ id: RIDE_B, start_lat: 32.82, start_lng: 74.98, end_lat: 32.9, end_lng: 75.05 }),
      ride({ id: 'full', seats_available: 0 }),
      ride({ id: 'cancelled', status: 'cancelled' }),
      ride({ id: 'done', status: 'completed' }),
      ride({ id: 'started', status: 'in_progress' }),
      ride({ id: 'past', departure_time: '2026-10-30T11:00:00.000Z' }),
      ride({ id: 'other', organization_id: OTHER }),
    ],
    drivers,
    organizationId: ORG,
    now: NOW,
  });
  assert.deepEqual(ranked.map((item) => item.ride.id), [RIDE_A, RIDE_B]);
  assert.ok(ranked[0].agent.score >= ranked[1].agent.score);
});

test('driving-route score is labeled separately from straight-line proximity', () => {
  const weights = normalizeAgentWeights({ pickupProximity: 30, destinationRoute: 30, departureFit: 20, seatAvailability: 10, preferences: 10 });
  assert.ok(Math.abs(Object.values(weights).reduce((sum, value) => sum + value, 0) - 1) < 0.001);
  const scored = agentScore({
    breakdown: { pickupProximity: 1, destinationProximity: 0.2, routeCompatibility: 0.2, departureFit: 1, capacity: 0.5, preferenceFit: 1, verification: 1 },
  }, { detourRatio: 0.1, weights });
  assert.equal(scored.routeMethod, 'driving-route');
  assert.ok(scored.parts.destinationRoute > 0.8);
});

test('missing pickup asks and does not search', async () => {
  const { agent, calls } = world();
  const reply = await agent.handle(user(), input('Find me a ride to MIET tomorrow morning.'));
  assert.equal(calls.search, 0);
  assert.equal(reply.locationRequest.field, 'pickup');
  assert.match(reply.message, /current location/i);
});

test('manual coordinates are used when permission is not shared', async () => {
  const { agent, calls } = world();
  await agent.handle(user(), input('Find me a ride to MIET tomorrow morning.'));
  const reply = await agent.handle(user(), input('My pickup is Gandhi Nagar', {
    resolvedPlaces: [{ role: 'pickup', label: 'Gandhi Nagar', latitude: 32.73, longitude: 74.86 }],
  }));
  assert.equal(calls.search, 1);
  assert.equal(reply.rides.length >= 1, true);
  assert.match(reply.message, /Pickup used: Gandhi Nagar/);
  assert.equal(JSON.stringify(reply).includes('SECRET-PLATE'), false);
  assert.equal(JSON.stringify(reply).includes('9999999999'), false);
  assert.equal(JSON.stringify(reply).includes('8888888888'), false);
});

test('no matching rides is an empty result, not an invented ride', async () => {
  const { agent, calls } = world([]);
  await agent.handle(user(), input('Find me a ride to MIET tomorrow morning.'));
  const reply = await agent.handle(user(), input('My pickup is Gandhi Nagar'));
  assert.equal(calls.search, 1);
  assert.equal(reply.rides, undefined);
  assert.match(reply.message, /could not find/i);
});

test('other organizations and unavailable rides are removed', async () => {
  const { agent } = world([
    ride({ organization_id: OTHER, id: 'foreign' }),
    ride({ status: 'cancelled', id: 'cancelled' }),
    ride({ seats_available: 0, id: 'full' }),
    ride({ status: 'completed', id: 'done' }),
    ride({ departure_time: '2026-10-30T08:00:00.000Z', id: 'past' }),
  ]);
  await agent.handle(user(), input('Find me a ride to MIET tomorrow morning.'));
  const reply = await agent.handle(user(), input('My pickup is Gandhi Nagar'));
  assert.equal(reply.rides, undefined);
  assert.match(reply.message, /could not find/i);
});

test('booking without confirmation does not create a request', async () => {
  const { agent, calls } = world();
  await agent.handle(user(), input('Find me a ride from Gandhi Nagar to MIET tomorrow morning.'));
  const reply = await agent.handle(user(), input('Book the first one.'));
  assert.equal(calls.request.length, 0);
  assert.equal(reply.confirmation.kind, 'booking');
  assert.match(reply.message, /Would you like me to send the ride request/);
});

test('an explicit later yes submits a pending request', async () => {
  const { agent, calls } = world();
  await agent.handle(user(), input('Find me a ride from Gandhi Nagar to MIET tomorrow morning.'));
  await agent.handle(user(), input('Book the first one.'));
  const reply = await agent.handle(user(), input('Yes, send the ride request.'));
  assert.deepEqual(calls.request, [RIDE_A]);
  assert.equal(reply.booking.status, 'pending');
  assert.match(reply.message, /pending/);
  assert.equal(/accepted by the driver/.test(reply.message), false);
});

test('a scripted model cannot book on the same turn or for another user', async () => {
  const calls = [];
  const guarded = createRideAgent({
    geocode: {
      isConfigured: () => false,
      async geocode(query) {
        return { latitude: 32.73, longitude: 74.86, label: query };
      },
    },
    sessionStore: createSessionStore({ now: () => NOW.getTime() }),
    dataFor: () => ({
      async pilotAllowed() { return true; },
      async organization() { return { id: ORG, name: 'MIET', allowedVehicleCategories: ['car'] }; },
      async searchRides() { return [ride()]; },
      async drivers() { return new Map([['driver-1', { full_name: 'Rahul', identity_verified: true, rating_avg: 5, rating_count: 2 }]]); },
      async loadRide() { return ride(); },
      async findActiveRequest() { return null; },
      async requestRide(id) {
        calls.push(id);
        return { status: 'accepted' };
      },
      async listRequests() { return []; },
      async cancelRequest() { return { status: 'cancelled' }; },
    }),
    completeChat: async (messages) => {
      const last = [...messages].reverse().find((item) => item.role === 'user');
      if (/book the first/i.test(last?.content || '')) {
        return {
          content: 'Booked and confirmed.',
          toolCalls: [{ id: 'call-1', function: { name: 'create_ride_request', arguments: JSON.stringify({ rideIndex: 1, rideId: RIDE_B, userId: 'attacker' }) } }],
        };
      }
      return { content: 'I booked a ride for ₹40.', toolCalls: [] };
    },
    now: () => NOW,
    log: () => {},
  });
  await guarded.handle(user(), input('Find me a ride from Gandhi Nagar to MIET tomorrow morning.'));
  const reply = await guarded.handle(user(), input('Book the first one.'));
  assert.deepEqual(calls, []);
  assert.equal(reply.confirmation?.kind, 'booking');
  assert.equal(/booked and confirmed/i.test(reply.message), false);
});

test('duplicate and last-seat failures do not claim success', async () => {
  const { agent, calls, state } = world();
  await agent.handle(user(), input('Find me a ride from Gandhi Nagar to MIET tomorrow morning.'));
  await agent.handle(user(), input('Book the first one.'));
  state.existing = { id: 'request-9', status: 'pending' };
  const duplicate = await agent.handle(user(), input('Yes, send the ride request.'));
  assert.equal(calls.request.length, 0);
  assert.match(duplicate.message, /already have a request/i);
  assert.match(duplicate.message, /pending/);

  const raced = world();
  await raced.agent.handle(user(), input('Find me a ride from Gandhi Nagar to MIET tomorrow morning.'));
  await raced.agent.handle(user(), input('Book the second one.'));
  raced.state.seats = 0;
  const lost = await raced.agent.handle(user(), input('Yes, send the ride request.'));
  assert.equal(raced.calls.request.length, 0);
  assert.match(lost.message, /did not submit/i);

  const thrown = world();
  await thrown.agent.handle(user(), input('Find me a ride from Gandhi Nagar to MIET tomorrow morning.'));
  await thrown.agent.handle(user(), input('Request ride 1.'));
  thrown.state.requestError = new Error('No seats available on this ride');
  const race = await thrown.agent.handle(user(), input('Yes, send the ride request.'));
  assert.match(race.message, /did not submit/i);
  assert.equal(race.booking ?? null, null);
});

test('a ride that disappears before confirmation is not requested', async () => {
  const { agent, calls, state } = world();
  await agent.handle(user(), input('Find me a ride from Gandhi Nagar to MIET tomorrow morning.'));
  await agent.handle(user(), input('Book the first one.'));
  state.status = 'cancelled';
  const reply = await agent.handle(user(), input('Yes, send the ride request.'));
  assert.equal(calls.request.length, 0);
  assert.match(reply.message, /no longer available/i);
});

test('booking status uses the stored request state', async () => {
  const { agent, state } = world();
  state.requests = [{
    id: 'request-1', status: 'accepted', ride: {
      id: RIDE_A, organization_id: ORG, start_label: 'Gandhi Nagar', end_label: 'MIET',
      departure_time: '2026-10-31T03:00:00.000Z', status: 'active',
    },
  }];
  const reply = await agent.handle(user(), input('What is my booking status?'));
  assert.match(reply.message, /accepted by the driver/);
  assert.match(reply.message, /not an accepted seat|pending request is not/i);
});

test('details for a ride outside the search are refused', async () => {
  const { agent, calls } = world();
  await agent.handle(user(), input('Find me a ride from Gandhi Nagar to MIET tomorrow morning.'));
  const reply = await agent.handle(user(), input('View details of ride 9.'));
  assert.match(reply.message, /latest search/i);
  assert.equal(calls.request.length, 0);
});

test('ordinary assistant path stays free of ride tools', async () => {
  let assistantCalls = 0;
  let agentCalls = 0;
  const handler = createAssistantHandler({
    assistant: async () => {
      assistantCalls += 1;
      return { message: 'Open Find Ride and choose a pickup.', createdAt: NOW.toISOString() };
    },
    rideAgent: { shouldHandle: () => false, handle: async () => { agentCalls += 1; return { message: 'no' }; } },
    loadRideContext: async () => { throw new Error('should not load'); },
    consume: () => {},
  });
  const res = { writableEnded: false, json(body) { this.body = body; }, on() {}, off() {} };
  await handler({ user: user(), body: { message: 'How do I find a ride?', history: [] } }, res);
  assert.equal(assistantCalls, 1);
  assert.equal(agentCalls, 0);
  assert.match(res.body.message, /Find Ride/);
});

test('the existing assistant still rejects provider tool calls', async () => {
  const respond = createAzureAssistant({
    env: {
      AZURE_OPENAI_ENDPOINT: 'https://example.openai.azure.com/',
      AZURE_OPENAI_API_KEY: 'test-key',
      AZURE_OPENAI_DEPLOYMENT: 'gpt',
      AZURE_OPENAI_API_VERSION: '2024-02-15-preview',
    },
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body.tools, undefined);
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok', tool_calls: [{ id: '1' }] } }] }), {
        status: 200, headers: { 'content-length': '80' },
      });
    },
  });
  await assert.rejects(
    () => respond({ message: 'Hello', history: [] }),
    (error) => error instanceof AiError && error.code === 'INVALID_PROVIDER_RESPONSE',
  );
});

test('chat input still accepts the original message shape', () => {
  const parsed = validateChatInput({ message: 'Hello', history: [{ role: 'user', content: 'Hi' }] });
  assert.equal(parsed.message, 'Hello');
  assert.equal(parsed.includeRideStatus, false);
  assert.equal(parsed.location, null);
});

test('existing assistant files keep the launcher and Azure path', () => {
  const chatbot = readFileSync(new URL('./chatbot.js', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/features/assistant/RideLoopAssistant.tsx', import.meta.url), 'utf8');
  assert.match(chatbot, /createAzureAssistant/);
  assert.match(chatbot, /includeRideStatus/);
  assert.match(ui, /assistant-launcher/);
  assert.match(ui, /How do I find a ride\?/);
  assert.match(ui, /Include my recent ride statuses/);
  assert.equal(chatbot.includes('murf'), false);
});
