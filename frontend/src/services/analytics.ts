import { useEffect, useState } from 'react';

import { staffRows, when } from '../lib/staff';

export interface SeriesData {
  d: string;
  users: number;
  rides: number;
  bookings: number;
  completed: number;
  cancelled: number;
}

export interface OrgBar {
  name: string;
  rides: number;
  bookings: number;
}

export const useAnalytics = (_org?: string) => {
  const [series, setSeries] = useState<SeriesData[]>([]);
  const [orgBars, setOrgBars] = useState<OrgBar[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      staffRows<Record<string, unknown>>('admin_list_users'),
      staffRows<Record<string, unknown>>('admin_list_rides'),
      staffRows<Record<string, unknown>>('admin_list_ride_requests'),
    ])
      .then(([users, rides, bookings]) => {
        if (cancelled) return;
        const days: SeriesData[] = [];
        const today = when(new Date().toISOString()).date;
        const start = new Date(`${today}T00:00:00+05:30`);
        for (let offset = 13; offset >= 0; offset -= 1) {
          const key = when(new Date(start.getTime() - offset * 86400000).toISOString()).date;
          days.push({
            d: key,
            users: users.filter((row) => when(row.created_at).date === key).length,
            rides: rides.filter((row) => when(row.created_at).date === key).length,
            bookings: bookings.filter((row) => when(row.created_at).date === key).length,
            completed: rides.filter(
              (row) => row.status === 'completed' && when(row.departure_time).date === key,
            ).length,
            cancelled: rides.filter(
              (row) => row.status === 'cancelled' && when(row.created_at).date === key,
            ).length,
          });
        }
        setSeries(days);
        setOrgBars([
          { name: 'All organizations', rides: rides.length, bookings: bookings.length },
        ]);
      })
      .catch(() => {
        if (!cancelled) {
          setSeries([]);
          setOrgBars([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { series, orgBars, loading };
};
