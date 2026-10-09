import { useEffect, useState } from 'react';

export interface Organization {
  id: string;
  name: string;
  location: string;
  status: string;
  users: number;
  activeRides: number;
  admins: number;
  bookings: number;
  created: string;
  lastActivity: string;
}

export const useOrganizations = () => {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/organizations')
      .then((res) => res.json())
      .then((data) => setOrganizations(data))
      .finally(() => setLoading(false));
  }, []);

  return { organizations, loading };
};