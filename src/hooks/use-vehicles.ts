import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { fetchUserVehicles, saveUserVehicle, type SaveVehicleInput } from '@/services/vehicles/db';
import { useAuth } from '@/lib/auth-provider';

export const VEHICLES_QUERY_KEY = ['user-vehicles'] as const;

export function useVehicles() {
  const { session } = useAuth();
  return useQuery({
    queryKey: [...VEHICLES_QUERY_KEY, session?.user.id ?? 'anon'],
    queryFn: fetchUserVehicles,
    enabled: Boolean(session?.user.id),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

export function useSaveVehicle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveVehicleInput) => saveUserVehicle(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: VEHICLES_QUERY_KEY });
    },
  });
}
