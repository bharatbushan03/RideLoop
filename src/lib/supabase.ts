import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { env } from '@/lib/env';
import { resolveSupabaseUrl } from '@/lib/resolve-supabase-url';
import { supabaseSecureStorage } from '@/lib/storage';
import type { Database } from '@/types/database';

let client: SupabaseClient<Database> | null = null;
let activeUrl: string | null = null;
let realtimeChannelSequence = 0;

/**
 * Returns a singleton Supabase client.
 * Session tokens are persisted via Expo SecureStore on native.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  const supabaseUrl = resolveSupabaseUrl(env.supabaseUrl);

  if (client && activeUrl === supabaseUrl) {
    return client;
  }

  client = createClient<Database>(supabaseUrl, env.supabaseAnonKey, {
    auth: {
      storage: supabaseSecureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
  activeUrl = supabaseUrl;

  return client;
}

/** Lazy client — avoids pinning loopback URL before Expo exposes Metro host. */
export const supabase: SupabaseClient<Database> = new Proxy({} as SupabaseClient<Database>, {
  get(_target, prop) {
    const resolved = getSupabaseClient();
    const value = Reflect.get(resolved, prop, resolved) as unknown;
    return typeof value === 'function'
      ? (value as (...args: unknown[]) => unknown).bind(resolved)
      : value;
  },
});

/** Create a fresh topic for every subscription attempt, including effect reconnects. */
export function createRealtimeChannel(topic: string) {
  return supabase.channel(`${topic}:${++realtimeChannelSequence}`);
}
