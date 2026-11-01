/**
 * Typed environment access for GreenCommute.
 * Client environment variables are loaded from .env and inlined by Babel.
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

const rawAppEnv = optionalEnv(process.env.APP_ENV, 'development');

/** Placeholder sent by the phone. The API replaces it with the Supabase anon key. */
export const PUBLIC_SUPABASE_KEY = 'rideloop-public';

export const env = {
  supabaseUrl: optionalEnv(process.env.API_URL, ''),
  supabaseAnonKey: PUBLIC_SUPABASE_KEY,
  apiUrl: optionalEnv(process.env.API_URL, ''),
  mapsUseMock: optionalEnv(process.env.MAPS_USE_MOCK, 'false') === 'true',
  azureMapsStyle: optionalEnv(process.env.AZURE_MAPS_STYLE, 'road'),
  appEnv: rawAppEnv as AppEnv,
  pilotName: optionalEnv(process.env.PILOT_NAME, 'GreenCommute Closed Pilot'),
  isDev: rawAppEnv === 'development',
  isConfigured: (() => {
    const url = (process.env.API_URL ?? '').trim();
    return url.length > 0 && !url.includes('your-');
  })(),
  /** Pilot configuration flags (read from Supabase pilot_config table at runtime).
   *  These are the default values applied when the pilot_config table is seeded.
   *  Admins can override via the admin panel or RPC functions. */
  requireIdVerification: optionalEnv(process.env.REQUIRE_ID_VERIFICATION, 'true') === 'true',
  requireDriverVerification:
    optionalEnv(process.env.REQUIRE_DRIVER_VERIFICATION, 'true') === 'true',
  requireVehicleVerification:
    optionalEnv(process.env.REQUIRE_VEHICLE_VERIFICATION, 'false') === 'true',
  requireInsuranceVerification:
    optionalEnv(process.env.REQUIRE_INSURANCE_VERIFICATION, 'false') === 'true',
  enablePayments: optionalEnv(process.env.ENABLE_PAYMENTS, 'false') === 'true',
  enableChat: optionalEnv(process.env.ENABLE_CHAT, 'false') === 'true',
  enablePublicSignup: optionalEnv(process.env.ENABLE_PUBLIC_SIGNUP, 'false') === 'true',
} as const;

/** Strict check used when a live API connection is required. */
export function assertSupabaseConfigured(): void {
  requireEnv('API_URL', process.env.API_URL);

  if (!env.isConfigured) {
    throw new Error('The API is not configured. Set API_URL in .env.');
  }
}
