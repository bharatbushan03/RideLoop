import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL ?? '';
const key = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';

export const supabaseConfigured =
  url.length > 0 && !url.includes('your-project-ref') && key.length > 0 && key !== 'your-anon-key';

export const supabase = createClient(
  supabaseConfigured ? url : 'http://127.0.0.1:54321',
  supabaseConfigured ? key : 'public-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'implicit',
    },
  },
);
