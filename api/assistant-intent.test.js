import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isExplicitConfirmation,
  isRideAction,
  mergeSlots,
  parseRideIntent,
  parseSchedule,
  zonedLocalToUtc,
} from './assistant-intent.js';

const now = new Date('2026-10-30T12:00:00.000Z');
const timeZone = 'Asia/Kolkata';

test('extracts pickup, destination, and a morning window', () => {
  const intent = parseRideIntent('Find me a ride to MIET tomorrow morning.', { now, timeZone });
  assert.equal(intent.destinationQuery, 'MIET');
  assert.equal(intent.pickupQuery, null);
  assert.equal(intent.schedule.missing, false);
  assert.equal(intent.schedule.from.toISOString(), zonedLocalToUtc(2026, 10, 31, 5, 0, timeZone).toISOString());
  assert.equal(intent.schedule.to.toISOString(), zonedLocalToUtc(2026, 10, 31, 12, 0, timeZone).toISOString());
});

test('extracts both places and does not invent a date for a clock time', () => {
  const intent = parseRideIntent('I need a ride from Gandhi Nagar to Jammu University at 9 AM.', { now, timeZone });
  assert.equal(intent.pickupQuery, 'Gandhi Nagar');
  assert.equal(intent.destinationQuery, 'Jammu University');
  assert.equal(intent.schedule.missing, true);
  assert.equal(intent.schedule.reason, 'date');
});

test('treats my college as unresolved and keeps a relative hour window', () => {
  const intent = parseRideIntent('Find a ride going towards my college within the next hour.', { now, timeZone });
  assert.equal(intent.destinationQuery, null);
  assert.equal(intent.unresolvedPlace, 'my college');
  assert.equal(intent.schedule.missing, false);
  assert.equal(intent.schedule.to.getTime() - now.getTime(), 60 * 60 * 1000);
});

test('reads this evening in the user time zone', () => {
  const schedule = parseSchedule('Is anyone travelling to the railway station this evening?', { now, timeZone });
  assert.equal(schedule.missing, false);
  assert.equal(schedule.from.toISOString(), now.toISOString());
  assert.equal(schedule.to.toISOString(), zonedLocalToUtc(2026, 10, 30, 21, 0, timeZone).toISOString());
  const intent = parseRideIntent('Is anyone travelling to the railway station this evening?', { now, timeZone });
  assert.equal(intent.destinationQuery, 'railway station');
});

test('asks for a time instead of inventing one for tomorrow', () => {
  const intent = parseRideIntent('Find me the cheapest suitable ride tomorrow.', { now, timeZone });
  assert.equal(intent.preferences.cheapest, true);
  assert.equal(intent.destinationQuery, null);
  assert.equal(intent.schedule.missing, true);
  assert.equal(intent.schedule.reason, 'time');
  assert.equal(intent.schedule.dateKnown, true);
});

test('keeps a saved date when the next message only has a time', () => {
  const first = parseRideIntent('Find me a ride to MIET tomorrow.', { now, timeZone });
  const slots = mergeSlots(null, first, { now, timeZone });
  const second = parseRideIntent('around 8 AM', { now, timeZone });
  const merged = mergeSlots(slots, second, { now, timeZone });
  assert.equal(merged.destinationQuery, 'MIET');
  assert.equal(merged.schedule.missing, false);
  assert.equal(merged.schedule.from.toISOString(), zonedLocalToUtc(2026, 10, 31, 7, 30, timeZone).toISOString());
});

test('in 30 minutes stays ahead of now', () => {
  const schedule = parseSchedule('in 30 minutes', { now, timeZone });
  assert.equal(schedule.from.toISOString(), new Date(now.getTime() + 15 * 60_000).toISOString());
  assert.equal(schedule.to.toISOString(), new Date(now.getTime() + 45 * 60_000).toISOString());
});

test('booking words are not confirmation and a later yes is', () => {
  assert.equal(isExplicitConfirmation('Book the second ride.'), false);
  assert.equal(parseRideIntent('Book the second ride.', { now, timeZone }).rideIndex, 2);
  assert.equal(isExplicitConfirmation('Yes, send the ride request.'), true);
  assert.equal(isExplicitConfirmation('No, do not send it.'), false);
});

test('ordinary help questions do not enter the ride agent', () => {
  assert.equal(isRideAction('How do I find a ride?'), false);
  assert.equal(isRideAction('What are RideLoop\'s safety guidelines?'), false);
  assert.equal(isRideAction('Find me a ride to MIET tomorrow morning.'), true);
});
