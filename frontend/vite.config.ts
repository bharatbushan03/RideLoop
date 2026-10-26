import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const local = loadEnv(mode, here, '');
  const shared = loadEnv(mode, path.resolve(here, '..'), '');
  const hosted = (value: string | undefined) => (value?.includes('.supabase.co') ? value : '');
  const supabaseUrl =
    local.VITE_SUPABASE_URL || hosted(local.SUPABASE_URL) || hosted(shared.SUPABASE_URL);
  const supabaseAnonKey = local.VITE_SUPABASE_ANON_KEY || shared.SUPABASE_ANON_KEY || '';

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': 'http://localhost:4000',
      },
    },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseAnonKey),
      'import.meta.env.VITE_API_URL': JSON.stringify(local.VITE_API_URL || ''),
      'import.meta.env.VITE_ADMIN_DEV_OPEN': JSON.stringify(local.VITE_ADMIN_DEV_OPEN || ''),
      'import.meta.env.VITE_PERF_LOGGING': JSON.stringify(local.VITE_PERF_LOGGING || ''),
      'import.meta.env.VITE_AWS_MAP_STYLE_ID': JSON.stringify(local.VITE_AWS_MAP_STYLE_ID || ''),
      'import.meta.env.VITE_AWS_LOCATION_REGION': JSON.stringify(local.VITE_AWS_LOCATION_REGION || ''),
      'import.meta.env.VITE_AWS_LOCATION_PLACE_INDEX_NAME': JSON.stringify(
        local.VITE_AWS_LOCATION_PLACE_INDEX_NAME || '',
      ),
      'import.meta.env.VITE_AWS_LOCATION_API_KEY': JSON.stringify(
        local.VITE_AWS_LOCATION_API_KEY || '',
      ),
    },
  };
});
