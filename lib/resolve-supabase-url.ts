/**
 * Cloud Supabase URLs work from anywhere (emulator, device, production).
 * No host rewriting is needed — only local `npx supabase start` instances
 * required loopback remapping, which is no longer used.
 */
export function resolveSupabaseUrl(configuredUrl: string): string {
  return configuredUrl;
}
