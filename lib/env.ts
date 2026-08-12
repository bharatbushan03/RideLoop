/**
 * Typed environment access for RideLoop.
 * Only EXPO_PUBLIC_* variables are available in the client bundle.
 */

export type AppEnv = 'development' | 'staging' | 'production';

function requireEnv(key: string, value: string | undefined): string {
  if (!value || value.trim().length === 0) {
    throw new Error(
      `Missing environment variable: ${key}. Copy .env.example to .env and set your values.`,
    );
  }
  return value.trim();
}

function optionalEnv(value: string | undefined, fallback: string): string {
  if (!value || value.trim().length === 0) {
    return fallback;
  }
  return value.trim();
}

const rawAppEnv = optionalEnv(process.env.EXPO_PUBLIC_APP_ENV, 'development');

export const env = {
  supabaseUrl: optionalEnv(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    'https://your-project-ref.supabase.co',
  ),
  supabaseAnonKey: optionalEnv(
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    'your-anon-key',
  ),
  azureMapsKey: optionalEnv(process.env.EXPO_PUBLIC_AZURE_MAPS_KEY, ''),
  /** When true in non-production, use MockMapsProvider instead of Azure Maps. */
  mapsUseMock: optionalEnv(process.env.EXPO_PUBLIC_MAPS_USE_MOCK, 'false') === 'true',
  appEnv: rawAppEnv as AppEnv,
  pilotName: optionalEnv(process.env.EXPO_PUBLIC_PILOT_NAME, 'RideLoop Closed Pilot'),
  isDev: rawAppEnv === 'development',
  isConfigured: (() => {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
    const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
    return (
      url.length > 0 &&
      !url.includes('your-project-ref') &&
      key.length > 0 &&
      key !== 'your-anon-key'
    );
  })(),
} as const;

/** Strict check used when a live Supabase connection is required. */
export function assertSupabaseConfigured(): void {
  requireEnv('EXPO_PUBLIC_SUPABASE_URL', process.env.EXPO_PUBLIC_SUPABASE_URL);
  requireEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY', process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

  if (!env.isConfigured) {
    throw new Error(
      'Supabase is not configured. Update EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.',
    );
  }
}
