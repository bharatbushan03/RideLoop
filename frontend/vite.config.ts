import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));

const apiProxy = {
  target: 'http://localhost:4000',
  ws: true,
};

export default defineConfig(({ mode }) => {
  const local = loadEnv(mode, here, '');
  const shared = loadEnv(mode, path.resolve(here, '..'), '');

  const proxy = {
    '/api': apiProxy,
    '/rest': apiProxy,
    '/auth': apiProxy,
    '/storage': apiProxy,
    '/realtime': apiProxy,
    '/functions': apiProxy,
  };

  return {
    plugins: [react()],
    server: {
      proxy,
    },
    preview: {
      proxy,
    },
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(local.VITE_API_URL || ''),
      'import.meta.env.VITE_ADMIN_DEV_OPEN': JSON.stringify(local.VITE_ADMIN_DEV_OPEN || ''),
      'import.meta.env.VITE_PERF_LOGGING': JSON.stringify(local.VITE_PERF_LOGGING || ''),
      'import.meta.env.VITE_AZURE_MAPS_STYLE': JSON.stringify(
        local.VITE_AZURE_MAPS_STYLE || shared.AZURE_MAPS_STYLE || '',
      ),
    },
  };
});
