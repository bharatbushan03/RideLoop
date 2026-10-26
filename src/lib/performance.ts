import { env } from '@/lib/env';

type PerformanceFields = Record<string, boolean | number | string | null | undefined>;

const startedAt = Date.now();

function clock(): number {
  return typeof globalThis.performance?.now === 'function'
    ? globalThis.performance.now()
    : Date.now() - startedAt;
}

export function performanceNow(): number {
  return clock();
}

export function performanceLoggingEnabled(): boolean {
  return env.isDev || process.env.PERF_LOGGING === 'true';
}

/**
 * Emits local, structured timing data without sending user or location data
 * anywhere. Enable in a release build with PERF_LOGGING=true when profiling a
 * physical device or staging environment.
 */
export function performanceEvent(name: string, fields: PerformanceFields = {}): void {
  if (!performanceLoggingEnabled()) return;
  // Structured profiling is intentionally visible in the device console.
  // eslint-disable-next-line no-console
  console.info(
    JSON.stringify({
      event: `performance.${name}`,
      at: new Date().toISOString(),
      ...fields,
    }),
  );
}

export function startPerformanceSpan(name: string, fields: PerformanceFields = {}) {
  const start = clock();
  return {
    end(extra: PerformanceFields = {}) {
      const durationMs = clock() - start;
      performanceEvent(name, { ...fields, ...extra, durationMs: Number(durationMs.toFixed(1)) });
      return durationMs;
    },
  };
}
