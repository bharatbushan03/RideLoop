/**
 * Durable ride notification worker.
 *
 * The queue lives in Supabase, so a Render restart does not lose scheduled
 * events. Claiming, lease recovery, and event deduplication happen in SQL;
 * this process only performs bounded polling and retry backoff.
 */

function retryDelaySeconds(attempts) {
  return Math.min(10 * 60, 5 * 2 ** Math.max(0, attempts - 1));
}

function errorMessage(error) {
  if (error instanceof Error) {
    return error.message;
  }

  if (error && typeof error === 'object') {
    const details = error;
    const parts = [details.code, details.message, details.details, details.hint].filter(
      (value) => typeof value === 'string' && value.trim(),
    );
    if (parts.length > 0) {
      return parts.join(' — ');
    }

    try {
      return JSON.stringify(error);
    } catch {
      return 'Unknown worker error';
    }
  }

  return String(error);
}

function isTransientRpcError(error) {
  const status = error && typeof error === 'object' ? error.status : undefined;
  if (typeof status === 'number' && [408, 425, 429, 500, 502, 503, 504].includes(status)) {
    return true;
  }

  const message = errorMessage(error).toLowerCase();
  return /fetch failed|econnreset|econnrefused|etimedout|eai_again|network request failed/.test(
    message,
  );
}

async function wait(milliseconds) {
  if (milliseconds <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function rpcWithRetry(client, name, args, { attempts, baseDelayMs }) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const result = await client.rpc(name, args);
      if (!result.error || !isTransientRpcError(result.error) || attempt === attempts - 1) {
        return result;
      }
    } catch (error) {
      if (!isTransientRpcError(error) || attempt === attempts - 1) {
        throw error;
      }
    }

    await wait(baseDelayMs * 2 ** attempt);
  }

  throw new Error(`RPC ${name} failed after ${attempts} attempts.`);
}

export function createRideNotificationWorker({
  client,
  intervalMs = 15_000,
  logger = console,
  startImmediately = true,
  rpcRetryAttempts = 3,
  rpcRetryBaseDelayMs = 250,
}) {
  let ticking = false;

  const tick = async () => {
    if (ticking) return;
    ticking = true;
    try {
      const { data: jobs, error } = await rpcWithRetry(
        client,
        'claim_ride_notification_jobs',
        { p_limit: 25 },
        { attempts: rpcRetryAttempts, baseDelayMs: rpcRetryBaseDelayMs },
      );
      if (error) throw error;

      for (const job of jobs ?? []) {
        try {
          const { data: processed, error: processError } = await rpcWithRetry(
            client,
            'process_ride_notification_job',
            { p_job_id: job.id },
            { attempts: rpcRetryAttempts, baseDelayMs: rpcRetryBaseDelayMs },
          );
          if (processError) throw processError;

          // `false` means the ride was cancelled/rescheduled or the booking is
          // no longer eligible. It is a successful no-op, not a retry.
          const { error: completeError } = await rpcWithRetry(
            client,
            'complete_ride_notification_job',
            { p_job_id: job.id },
            { attempts: rpcRetryAttempts, baseDelayMs: rpcRetryBaseDelayMs },
          );
          if (completeError) throw completeError;
          if (processed === false) {
            logger.info?.('ride notification job skipped', { jobId: job.id });
          }
        } catch (jobError) {
          const message = errorMessage(jobError);
          const result = await rpcWithRetry(
            client,
            'retry_ride_notification_job',
            {
              p_job_id: job.id,
              p_error: message,
              p_delay_seconds: retryDelaySeconds(Number(job.attempts) || 1),
            },
            { attempts: rpcRetryAttempts, baseDelayMs: rpcRetryBaseDelayMs },
          );
          if (result.error) {
            logger.error?.('ride notification retry update failed', {
              jobId: job.id,
              error: errorMessage(result.error),
            });
          }
        }
      }
    } catch (error) {
      logger.error?.('ride notification worker tick failed', {
        error: errorMessage(error),
      });
    } finally {
      ticking = false;
    }
  };

  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();
  if (startImmediately) void tick();

  return {
    tick,
    stop: () => clearInterval(timer),
  };
}
