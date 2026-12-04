import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClientProvider } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/react-query-persist-client';
import { type ReactNode, useEffect, useState } from 'react';

import { AuthProvider } from '@/lib/auth-provider';
import {
  createQueryClient,
  PERSISTED_HOME_CACHE_MAX_AGE,
  shouldPersistQuery,
} from '@/lib/query-client';
import { hydrateRouteCache } from '@/services/navigation/route-cache';

const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'greencommute:home-cache:v1',
  throttleTime: 1000,
});

type AppProvidersProps = {
  children: ReactNode;
};

export function AppProviders({ children }: AppProvidersProps) {
  const [queryClient] = useState(() => createQueryClient());

  useEffect(() => {
    void hydrateRouteCache();
    const [unsubscribe, restored] = persistQueryClient({
      queryClient,
      persister: queryPersister,
      maxAge: PERSISTED_HOME_CACHE_MAX_AGE,
      buster: 'home-cache-v1',
      dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
    });
    void restored.catch(() => {
      console.warn('Could not restore the cached home data. It will be refreshed from the server.');
    });
    return unsubscribe;
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
