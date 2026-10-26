import test from 'node:test';
import assert from 'node:assert/strict';

import { createRideNotificationWorker } from './ride-worker.js';

test('notification worker retries transient processing failures with durable RPC state', async () => {
  const calls = [];
  const client = {
    async rpc(name, args) {
      calls.push([name, args]);
      if (name === 'claim_ride_notification_jobs') {
        return { data: [{ id: 'job-1', attempts: 2, payload: {} }], error: null };
      }
      if (name === 'process_ride_notification_job') {
        return { data: null, error: new Error('temporary push queue outage') };
      }
      return { data: true, error: null };
    },
  };
  const worker = createRideNotificationWorker({
    client,
    startImmediately: false,
    intervalMs: 60_000,
  });
  await worker.tick();
  worker.stop();

  assert.equal(calls[0][0], 'claim_ride_notification_jobs');
  assert.equal(calls[1][0], 'process_ride_notification_job');
  assert.equal(calls[2][0], 'retry_ride_notification_job');
  assert.equal(calls[2][1].p_job_id, 'job-1');
  assert.ok(calls[2][1].p_delay_seconds >= 5);
});

test('worker marks cancelled or rescheduled jobs complete without retrying', async () => {
  const calls = [];
  const client = {
    async rpc(name, args) {
      calls.push(name);
      if (name === 'claim_ride_notification_jobs') {
        return { data: [{ id: 'job-2', attempts: 1, payload: {} }], error: null };
      }
      if (name === 'process_ride_notification_job') return { data: false, error: null };
      return { data: true, error: null };
    },
  };
  const worker = createRideNotificationWorker({
    client,
    startImmediately: false,
    intervalMs: 60_000,
    logger: { info() {}, error() {} },
  });
  await worker.tick();
  worker.stop();
  assert.deepEqual(calls, [
    'claim_ride_notification_jobs',
    'process_ride_notification_job',
    'complete_ride_notification_job',
  ]);
});

test('worker retries transient Supabase transport failures before logging an error', async () => {
  let claimAttempts = 0;
  const errors = [];
  const client = {
    async rpc(name) {
      if (name === 'claim_ride_notification_jobs') {
        claimAttempts += 1;
        if (claimAttempts < 3) {
          return {
            data: null,
            error: { message: 'TypeError: fetch failed', details: 'read ECONNRESET' },
          };
        }
        return { data: [], error: null };
      }
      return { data: true, error: null };
    },
  };
  const worker = createRideNotificationWorker({
    client,
    startImmediately: false,
    intervalMs: 60_000,
    rpcRetryBaseDelayMs: 0,
    logger: { error: (...args) => errors.push(args) },
  });

  await worker.tick();
  worker.stop();

  assert.equal(claimAttempts, 3);
  assert.equal(errors.length, 0);
});
