const nativeFetch = globalThis.fetch.bind(globalThis);

export function performanceLoggingEnabled() {
  return process.env.PERF_LOGGING === 'true';
}

function safePath(input) {
  try {
    return new URL(typeof input === 'string' ? input : input.url).pathname;
  } catch {
    return 'unknown';
  }
}

/**
 * Supabase JS accepts a fetch implementation. This records gateway/DB request
 * time separately from the outer API request without logging tokens, query
 * strings, bodies, or location payloads.
 */
export async function instrumentedFetch(input, init) {
  if (!performanceLoggingEnabled()) return nativeFetch(input, init);
  const startedAt = process.hrtime.bigint();
  try {
    const response = await nativeFetch(input, init);
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    console.info(
      JSON.stringify({
        event: 'performance.supabase.request',
        path: safePath(input),
        method: init?.method || 'GET',
        status: response.status,
        durationMs: Number(durationMs.toFixed(1)),
      }),
    );
    return response;
  } catch (error) {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    console.info(
      JSON.stringify({
        event: 'performance.supabase.request',
        path: safePath(input),
        method: init?.method || 'GET',
        status: 0,
        durationMs: Number(durationMs.toFixed(1)),
        error: error instanceof Error ? error.name : 'fetch_error',
      }),
    );
    throw error;
  }
}
