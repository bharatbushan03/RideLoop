import { useEffect, useState } from 'react';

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

export const useAnalytics = (org?: string) => {
  const [series, setSeries] = useState<SeriesData[]>([]);
  const [orgBars, setOrgBars] = useState<OrgBar[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/analytics?org=${org || ''}`)
      .then((res) => res.json())
      .then((data) => {
        setSeries(data.series || []);
        setOrgBars(data.orgBars || []);
      })
      .finally(() => setLoading(false));
  }, [org]);

  return { series, orgBars, loading };
};