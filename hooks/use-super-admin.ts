import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-provider';
import { supabase } from '@/lib/supabase';

export function useSuperAdminRole() {
  const { session } = useAuth();

  return useQuery({
    queryKey: ['super-admin', 'role', session?.user.id ?? 'anon'],
    queryFn: fetchSuperAdminRole,
    enabled: Boolean(session?.user.id),
    staleTime: 60_000,
  });
}

async function fetchSuperAdminRole(): Promise<'super-admin' | 'organization-admin' | 'user'> {
  const { data, error } = await supabase.rpc('user_role');
  if (error) {
    throw error;
  }
  const role = (data ?? 'user') as 'super-admin' | 'organization-admin' | 'user';
  return role;
}
