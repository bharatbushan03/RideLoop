import { useEffect, useState } from 'react';

import { staffRows, titleCase, when } from '../lib/staff';

export interface Ride {
  id: string;
  driver: string;
  org: string;
  start: string;
  dest: string;
  date: string;
  time: string;
  seats: number;
  booked: number;
  status: string;
}

export const useRides = (_org?: string) => {
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    staffRows<Record<string, unknown>>('admin_list_rides')
      .then((rows) => {
        if (cancelled) return;
        setRides(
          rows.map((row) => {
            const departure = when(row.departure_time);
            return {
              id: String(row.ride_id || ''),
              driver: String(row.driver_name || 'Unknown'),
              org: '—',
              start: String(row.start_label || 'Unknown'),
              dest: String(row.end_label || 'Unknown'),
              date: departure.date,
              time: departure.time,
              seats: Number(row.seats_available ?? 0),
              booked: Number(row.accepted_count ?? 0),
              status: titleCase(row.status || 'active'),
            };
          }),
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRides([]);
          setError(err instanceof Error ? err.message : 'Could not load rides.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { rides, loading, error };
};
