import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { env } from '@/lib/env';
import { supabaseSecureStorage } from '@/lib/storage';
import type { Database } from '@/types/database';

let client: SupabaseClient<Database> | null = null;

/**
 * Returns a singleton Supabase client.
 * Session tokens are persisted via Expo SecureStore on native.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (client) {
    return client;
  }

  client = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      storage: supabaseSecureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  return client;
}

export const supabase = getSupabaseClient();
