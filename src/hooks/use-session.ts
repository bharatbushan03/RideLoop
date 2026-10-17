import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export { useAuth } from '@/lib/auth-provider';

/** @deprecated Use useAuth from @/lib/auth-provider */
export function useSession() {
  const { session, isLoading, isAuthenticated } = useAuth();
  return { session, isLoading, isAuthenticated };
}

export function useSupabaseHealth() {
  return useQuery({
    queryKey: [...QUERY_KEYS.session, 'health', env.isConfigured],
    queryFn: async () => {
      if (!env.isConfigured) {
        return { ok: false as const, reason: 'not_configured' as const };
      }

      const { error } = await supabase.from('profiles').select('id').limit(1);
      if (error) {
        return { ok: false as const, reason: error.message };
      }
      return { ok: true as const };
    },
    enabled: true,
    staleTime: 5 * 60_000,
  });
}
