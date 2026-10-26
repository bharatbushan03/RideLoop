import { supabase } from './supabase';

export const apiBase = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const base = apiBase;
const devOpen = import.meta.env.VITE_ADMIN_DEV_OPEN === 'true';
let requestSequence = 0;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  const token = data.session?.access_token;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  headers.set(
    'X-Request-ID',
    `admin-${Date.now().toString(36)}-${(requestSequence += 1).toString(36)}`,
  );
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  try {
    return await fetch(`${base}${path}`, { ...init, headers, signal: init.signal });
  } catch {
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
