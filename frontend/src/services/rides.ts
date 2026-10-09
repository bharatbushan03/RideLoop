import { useEffect, useState } from 'react';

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

export const useRides = (org?: string) => {
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/rides?org=${org || ''}`)
      .then((res) => res.json())
      .then((data) => setRides(data))
      .finally(() => setLoading(false));
  }, [org]);

  return { rides, loading };
};