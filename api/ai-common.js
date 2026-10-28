// Server-only primitives shared by the two optional AI features.
export class AiError extends Error {
  constructor(code, message, status = 503) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function aiRoute(handler) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await handler(req, res);
    } catch (error) {
      // Do not log conversations, provider bodies, headers, or credentials.
      if (!res.headersSent) {
        const known = error instanceof AiError;
        if (known && error.status === 429) res.setHeader('Retry-After', '60');
        res.status(known ? error.status : 503).json({
          code: known ? error.code : 'AI_UNAVAILABLE',
          error: known ? error.message : 'This feature is temporarily unavailable. Try again shortly.',
        });
      }
    }
  };
}

export function boundedInteger(value, fallback, min, max) {
  if (value == null || value === '') return fallback;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
}

/** Bounded, per-process limits; deploy a shared gateway limit before scaling out. */
export function createAiLimiter({ now = Date.now, maxEntries = 10_000 } = {}) {
  const windows = new Map();
  return function consume(key, limit, windowMs = 60_000) {
    const time = now();
    let entry = windows.get(key);
    if (!entry || entry.until <= time) {
      for (const [oldKey, value] of windows) {
        if (value.until <= time) windows.delete(oldKey);
      }
      if (windows.size >= maxEntries) {
        throw new AiError('AI_BUSY', 'This feature is busy. Please try again shortly.', 429);
      }
      entry = { count: 0, until: time + windowMs };
      windows.set(key, entry);
    }
    if (entry.count >= limit) {
      throw new AiError('RATE_LIMITED', 'Too many requests. Please wait a minute and try again.', 429);
    }
    entry.count += 1;
  };
}

/** Enforces a size limit while reading, even without Content-Length. */
export async function readBoundedBody(response, maxBytes) {
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new AiError('INVALID_PROVIDER_RESPONSE', 'The AI service returned an unusable response.', 502);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new AiError('INVALID_PROVIDER_RESPONSE', 'The AI service returned no response.', 502);
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new AiError('INVALID_PROVIDER_RESPONSE', 'The AI service returned an unusable response.', 502);
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  } finally {
    reader.releaseLock();
  }
}

export async function providerRequest(url, init, {
  fetchImpl = fetch,
  timeoutMs = 20_000,
  maxBytes = 64_000,
  signal,
} = {}) {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetchImpl(url, {
      ...init,
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) {
      await response.body?.cancel();
      if ([401, 403].includes(response.status)) {
        throw new AiError('PROVIDER_AUTH', 'The AI service needs administrator configuration.', 503);
      }
      if (response.status === 429) {
        throw new AiError('PROVIDER_RATE_LIMIT', 'The AI service is busy. Please try again in a minute.', 429);
      }
      if (response.status === 404) {
        throw new AiError('PROVIDER_DEPLOYMENT', 'The configured AI service is unavailable. Contact your administrator.', 503);
      }
      throw new AiError('PROVIDER_UNAVAILABLE', 'The AI service could not complete this request. Try again shortly.', 503);
    }
    return await readBoundedBody(response, maxBytes);
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (timeout.aborted) {
      throw new AiError('PROVIDER_TIMEOUT', 'The AI service took too long. Please try again.', 504);
    }
    throw new AiError('PROVIDER_CONNECTION', 'The AI connection was interrupted. Please try again.', 503);
  }
}

export function parseProviderJson(bytes) {
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new AiError('INVALID_PROVIDER_RESPONSE', 'The AI service returned an unusable response. Try again.', 502);
  }
}
