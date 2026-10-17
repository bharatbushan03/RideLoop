import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const local = loadEnv(mode, here, '');
  const shared = loadEnv(mode, path.resolve(here, '..'), '');
  const supabaseUrl = local.VITE_SUPABASE_URL || shared.SUPABASE_URL || '';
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
    },
  };
});
