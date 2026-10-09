import { useEffect, useState } from 'react';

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

export const useBookings = (org?: string) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/bookings?org=${org || ''}`)
      .then((res) => res.json())
      .then((data) => setBookings(data))
      .finally(() => setLoading(false));
  }, [org]);

  return { bookings, loading };
};