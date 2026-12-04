import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createRideNotificationWorker } from './ride-worker.js';

describe('ride notification worker', () => {
  it('retries a transient Supabase fetch failure and processes the next result', async () => {
    let calls = 0;
    const worker = createRideNotificationWorker({
      client: {
        async rpc() {
          calls += 1;
          if (calls === 1) throw new TypeError('fetch failed');
          return { data: [], error: null };
        },
      },
      logger: { error() { assert.fail('successful retry should not log a tick failure'); } },
      startImmediately: false,
      rpcRetryBaseDelayMs: 1,
    });

    try {
      await worker.tick();
      assert.equal(calls, 2);
    } finally {
      worker.stop();
    }
  });

  it('logs once after exhausting retries for a persistent fetch failure', async () => {
    let calls = 0;
    const errors = [];
    const worker = createRideNotificationWorker({
      client: {
        async rpc() {
          calls += 1;
          throw new TypeError('fetch failed');
        },
      },
      logger: { error: (...args) => errors.push(args) },
      startImmediately: false,
      rpcRetryAttempts: 3,
      rpcRetryBaseDelayMs: 1,
    });

    try {
      await worker.tick();
      assert.equal(calls, 3);
      assert.equal(errors.length, 1);
      assert.equal(errors[0][0], 'ride notification worker tick failed');
    } finally {
      worker.stop();
    }
  });
});
