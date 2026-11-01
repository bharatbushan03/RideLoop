import { createClient } from '@supabase/supabase-js';

const PUBLIC_SUPABASE_KEY = 'rideloop-public';

function apiOrigin(): string {
  const configured = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return '';
}

const url = apiOrigin();

export const supabaseConfigured = url.length > 0;

export const supabase = createClient(supabaseConfigured ? url : 'http://127.0.0.1:4000', PUBLIC_SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'implicit',
  },
});
