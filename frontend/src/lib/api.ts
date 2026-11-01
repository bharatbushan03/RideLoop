import { supabase } from './supabase';
import { performanceEvent, performanceNow } from './performance';

export const apiBase = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const base = apiBase;
const devOpen = import.meta.env.DEV && import.meta.env.VITE_ADMIN_DEV_OPEN === 'true';
let requestSequence = 0;
let sessionRead: Promise<string | null> | null = null;

async function currentAccessToken(): Promise<string | null> {
  if (!sessionRead) {
    sessionRead = supabase.auth
      .getSession()
      .then(({ data }) => data.session?.access_token ?? null)
      .finally(() => {
        sessionRead = null;
      });
  }
  return sessionRead;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const startedAt = performanceNow();
  const sessionStartedAt = performanceNow();
  const token = await currentAccessToken();
  const sessionMs = performanceNow() - sessionStartedAt;
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const requestId = `admin-${Date.now().toString(36)}-${(requestSequence += 1).toString(36)}`;
  headers.set('X-Request-ID', requestId);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const networkStartedAt = performanceNow();
  try {
    const response = await fetch(`${base}${path}`, { ...init, headers, signal: init.signal });
    performanceEvent('api.client', {
      path,
      requestId,
      status: response.status,
      sessionMs: Number(sessionMs.toFixed(1)),
      networkMs: Number((performanceNow() - networkStartedAt).toFixed(1)),
      totalMs: Number((performanceNow() - startedAt).toFixed(1)),
    });
    return response;
  } catch {
    performanceEvent('api.client', {
      path,
      requestId,
      ok: false,
      sessionMs: Number(sessionMs.toFixed(1)),
      networkMs: Number((performanceNow() - networkStartedAt).toFixed(1)),
      totalMs: Number((performanceNow() - startedAt).toFixed(1)),
    });
    const where = base || 'http://localhost:4000';
    throw new ApiError(
      `Cannot reach the GreenCommute API at ${where}. Start the API, then try again.`,
      0,
    );
  }
}

export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await api(path, init);
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401) {
    if (!devOpen) window.dispatchEvent(new Event('greencommute-session-expired'));
    throw new ApiError('Your session has expired. Sign in again.', 401);
  }
  if (!response.ok) {
    throw new ApiError(payload.error || 'Request failed.', response.status);
  }
  return payload as T;
}
