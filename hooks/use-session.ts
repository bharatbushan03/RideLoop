import { useQuery } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { QUERY_KEYS } from '@/constants/app';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setIsLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return { session, isLoading, isAuthenticated: Boolean(session) };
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
