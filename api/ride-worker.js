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

export function createRideNotificationWorker({
  client,
  intervalMs = 15_000,
  logger = console,
  startImmediately = true,
}) {
  let ticking = false;

  const tick = async () => {
    if (ticking) return;
    ticking = true;
    try {
      const { data: jobs, error } = await client.rpc('claim_ride_notification_jobs', {
        p_limit: 25,
      });
      if (error) throw error;

      for (const job of jobs ?? []) {
        try {
          const { data: processed, error: processError } = await client.rpc(
            'process_ride_notification_job',
            { p_job_id: job.id },
          );
          if (processError) throw processError;

          // `false` means the ride was cancelled/rescheduled or the booking is
          // no longer eligible. It is a successful no-op, not a retry.
          await client.rpc('complete_ride_notification_job', { p_job_id: job.id });
          if (processed === false) {
            logger.info?.('ride notification job skipped', { jobId: job.id });
          }
        } catch (jobError) {
          const message = jobError instanceof Error ? jobError.message : String(jobError);
          const result = await client.rpc('retry_ride_notification_job', {
            p_job_id: job.id,
            p_error: message,
            p_delay_seconds: retryDelaySeconds(Number(job.attempts) || 1),
          });
          if (result.error) {
            logger.error?.('ride notification retry update failed', {
              jobId: job.id,
              error: result.error.message,
            });
          }
        }
      }
    } catch (error) {
      logger.error?.('ride notification worker tick failed', {
        error: error instanceof Error ? error.message : String(error),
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
