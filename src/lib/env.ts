/**
 * Typed environment access for RideLoop.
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

export const env = {
  supabaseUrl: optionalEnv(process.env.SUPABASE_URL, 'https://rideloop-p8ot.onrender.com'),
  supabaseAnonKey: optionalEnv(process.env.SUPABASE_ANON_KEY, 'your-anon-key'),
  apiUrl: optionalEnv(process.env.API_URL, ''),
  googleMapsApiKey: optionalEnv(process.env.GOOGLE_MAPS_API_KEY, ''),
  googlePlacesApiKey: optionalEnv(process.env.GOOGLE_PLACES_API_KEY, ''),
  mapsUseOsm: optionalEnv(process.env.MAPS_USE_OSM, 'false') === 'true',
  mapsUseMock: optionalEnv(process.env.MAPS_USE_MOCK, 'false') === 'true',
  appEnv: rawAppEnv as AppEnv,
  pilotName: optionalEnv(process.env.PILOT_NAME, 'RideLoop Closed Pilot'),
  isDev: rawAppEnv === 'development',
  isConfigured: (() => {
    const url = process.env.SUPABASE_URL ?? '';
    const key = process.env.SUPABASE_ANON_KEY ?? '';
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

/** Strict check used when a live Supabase connection is required. */
export function assertSupabaseConfigured(): void {
  requireEnv('SUPABASE_URL', process.env.SUPABASE_URL);
  requireEnv('SUPABASE_ANON_KEY', process.env.SUPABASE_ANON_KEY);

  if (!env.isConfigured) {
    throw new Error(
      'Supabase is not configured. Update SUPABASE_URL and SUPABASE_ANON_KEY in .env.',
    );
  }
}
