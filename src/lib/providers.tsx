import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { type ReactNode, useState } from 'react';

import { AuthProvider } from '@/lib/auth-provider';
import {
  createQueryClient,
  PERSISTED_HOME_CACHE_MAX_AGE,
  shouldPersistQuery,
} from '@/lib/query-client';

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

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: PERSISTED_HOME_CACHE_MAX_AGE,
        buster: 'home-cache-v1',
        dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
      }}
      onError={() => {
        console.warn(
          'Could not restore the cached home data. It will be refreshed from the server.',
        );
      }}
    >
      <AuthProvider>{children}</AuthProvider>
    </PersistQueryClientProvider>
  );
}
