import { env } from '@/lib/env';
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
  const baseUrl = apiBaseUrl();
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new ApiError('Unable to read your session. Please sign in again.', 401);
  }

  const headers = new Headers(init.headers);
  const accessToken = data.session?.access_token;
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  } catch (error) {
    throw new ApiError(
      error instanceof Error
        ? error.message
        : 'Network error. Check your connection and try again.',
      0,
    );
  }

  const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload & T;
  if (!response.ok) {
    throw new ApiError(errorMessage(payload), response.status);
  }

  return payload as T;
}
