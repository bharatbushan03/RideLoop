import { useCallback, useEffect, useState } from 'react';

import { createRealtimeChannel, supabase } from '@/lib/supabase';
import { listRidePotholes } from '@/services/navigation/potholes';
import type { RoadPothole } from '@/types/database';

export function useRidePotholes(rideId: string) {
  const [potholes, setPotholes] = useState<RoadPothole[]>([]);

  useEffect(() => {
    let mounted = true;
    listRidePotholes(rideId)
      .then((rows) => {
        if (mounted) setPotholes(rows);
      })
      .catch(() => {
        if (mounted) setPotholes([]);
      });

    const channel = createRealtimeChannel(`road-potholes:${rideId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'road_potholes',
          filter: `ride_id=eq.${rideId}`,
        },
        (payload) => {
          const row = payload.new as RoadPothole;
          if (!row?.id) return;
          setPotholes((current) =>
            current.some((item) => item.id === row.id) ? current : [row, ...current],
          );
        },
      )
      .subscribe();

    return () => {
      mounted = false;
      void supabase.removeChannel(channel);
    };
  }, [rideId]);

  const addPothole = useCallback((row: RoadPothole) => {
    setPotholes((current) =>
      current.some((item) => item.id === row.id) ? current : [row, ...current],
    );
  }, []);

  return { potholes, addPothole };
}
