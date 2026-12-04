import { QueryClient, type Query } from '@tanstack/react-query';

export const PERSISTED_HOME_CACHE_MAX_AGE = 12 * 60 * 60 * 1000;

export function shouldPersistQuery(query: Query): boolean {
  const [scope, category, owner] = query.queryKey;
  return (
    scope === 'home' &&
    ['announcements', 'impact', 'achievements'].includes(String(category)) &&
    typeof owner === 'string' &&
    owner !== 'anon' &&
    owner !== 'none' &&
    query.state.data !== undefined
  );
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 5 * 60_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}
