import { useEffect, useState } from 'react';

import { staffRows, titleCase, when } from '../lib/staff';

export interface Booking {
  id: string;
  passenger: string;
  ride: string;
  org: string;
  driver: string;
  date: string;
  seats: number;
  status: string;
  created: string;
}

export const useBookings = (_org?: string) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    staffRows<Record<string, unknown>>('admin_list_ride_requests')
      .then((rows) => {
        if (cancelled) return;
        setBookings(
          rows.map((row) => ({
            id: String(row.request_id || ''),
            passenger: String(row.rider_name || 'Unknown'),
            ride: String(row.route || 'Unknown'),
            org: '—',
            driver: String(row.driver_name || 'Unknown'),
            date: when(row.created_at).date,
            seats: 1,
            status: titleCase(row.status || 'pending'),
            created: String(row.created_at || ''),
          })),
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBookings([]);
          setError(err instanceof Error ? err.message : 'Could not load bookings.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { bookings, loading, error };
};
