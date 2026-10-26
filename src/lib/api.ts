import { env } from '@/lib/env';
import { performanceEvent, performanceNow } from '@/lib/performance';
import { supabase } from '@/lib/supabase';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type ApiErrorPayload = {
  error?: unknown;
  message?: unknown;
};

let sessionRead: Promise<string | null> | null = null;
let requestSequence = 0;

async function currentAccessToken(): Promise<string | null> {
  if (!sessionRead) {
    sessionRead = supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) {
          throw new ApiError('Unable to read your session. Please sign in again.', 401);
        }
        return data.session?.access_token ?? null;
      })
      .finally(() => {
        sessionRead = null;
      });
  }
  return sessionRead;
}

function apiBaseUrl(): string {
  const baseUrl = env.apiUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new ApiError(
      'GreenCommute API is not configured. Set API_URL in .env and restart Metro.',
      0,
    );
  }

  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(baseUrl)) {
    throw new ApiError(
      'API_URL is invalid. Use a full URL such as http://localhost:4000, then restart Metro.',
      0,
    );
  }

  try {
    const parsed = new URL(baseUrl);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) {
      throw new Error('unsupported protocol or missing host');
    }
  } catch {
    throw new ApiError(
      'API_URL is invalid. Use a full URL such as http://localhost:4000, then restart Metro.',
      0,
    );
  }

  return baseUrl;
}

function errorMessage(payload: ApiErrorPayload): string {
  if (typeof payload.error === 'string' && payload.error.trim()) {
    return payload.error;
  }
  if (typeof payload.message === 'string' && payload.message.trim()) {
    return payload.message;
  }
  return 'Request failed.';
}

/**
 * Calls the GreenCommute API with the current Supabase access token, when one is
 * available. Supabase remains the source of session truth; the API receives
 * the session only as a bearer credential.
 */
export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const startedAt = performanceNow();
  const baseUrl = apiBaseUrl();
  const sessionStartedAt = performanceNow();
  const accessToken = await currentAccessToken();
  const sessionMs = performanceNow() - sessionStartedAt;

  const headers = new Headers(init.headers);
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  const requestId = `mobile-${Date.now().toString(36)}-${(requestSequence += 1).toString(36)}`;
  headers.set('X-Request-ID', requestId);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  const networkStartedAt = performanceNow();
  try {
    response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  } catch (error) {
    performanceEvent('api.client', {
      path,
      requestId,
      ok: false,
      sessionMs: Number(sessionMs.toFixed(1)),
      networkMs: Number((performanceNow() - networkStartedAt).toFixed(1)),
      totalMs: Number((performanceNow() - startedAt).toFixed(1)),
    });
    throw new ApiError(
      error instanceof Error
        ? error.message
        : 'Network error. Check your connection and try again.',
      0,
    );
  }

  const parseStartedAt = performanceNow();
  const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload & T;
  performanceEvent('api.client', {
    path,
    requestId,
    ok: response.ok,
    status: response.status,
    sessionMs: Number(sessionMs.toFixed(1)),
    networkMs: Number((parseStartedAt - networkStartedAt).toFixed(1)),
    parseMs: Number((performanceNow() - parseStartedAt).toFixed(1)),
    totalMs: Number((performanceNow() - startedAt).toFixed(1)),
  });
  if (!response.ok) {
    throw new ApiError(errorMessage(payload), response.status);
  }

  return payload as T;
}
