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
  supabaseAnonKey: optionalEnv(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, 'your-anon-key'),
  /** OpenStreetMap doesn't require API keys */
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
  /** Pilot configuration flags (read from Supabase pilot_config table at runtime).
   *  These are the default values applied when the pilot_config table is seeded.
   *  Admins can override via the admin panel or RPC functions. */
  requireIdVerification:
    optionalEnv(process.env.EXPO_PUBLIC_REQUIRE_ID_VERIFICATION, 'true') === 'true',
  requireDriverVerification:
    optionalEnv(process.env.EXPO_PUBLIC_REQUIRE_DRIVER_VERIFICATION, 'true') === 'true',
  requireVehicleVerification:
    optionalEnv(process.env.EXPO_PUBLIC_REQUIRE_VEHICLE_VERIFICATION, 'false') === 'true',
  requireInsuranceVerification:
    optionalEnv(process.env.EXPO_PUBLIC_REQUIRE_INSURANCE_VERIFICATION, 'false') === 'true',
  enablePayments: optionalEnv(process.env.EXPO_PUBLIC_ENABLE_PAYMENTS, 'false') === 'true',
  enableChat: optionalEnv(process.env.EXPO_PUBLIC_ENABLE_CHAT, 'false') === 'true',
  enablePublicSignup: optionalEnv(process.env.EXPO_PUBLIC_ENABLE_PUBLIC_SIGNUP, 'false') === 'true',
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
