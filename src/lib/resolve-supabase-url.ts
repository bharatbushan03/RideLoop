/**
 * Cloud Supabase URLs work from anywhere (emulator, device, production).
 * No host rewriting is needed — only local `npx supabase start` instances
 * required loopback remapping, which is no longer used.
 */
export function resolveSupabaseUrl(configuredUrl: string): string {
  const trimmed = configuredUrl.trim();
  if (!trimmed) {
    return trimmed;
  }

  // Some setups accidentally use REST/Auth endpoint URLs in .env. The client
  // expects the project base URL and builds /rest/v1 and /auth/v1 internally.
  const normalized = trimmed.replace(/\/(rest|auth)\/v1\/?$/i, '');
  return normalized.replace(/\/+$/, '');
}
