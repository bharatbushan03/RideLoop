import { useEffect, useState } from 'react';

import { api } from '../lib/api';
import { staffRows, titleCase } from '../lib/staff';

export interface Organization {
  id: string;
  name: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  status: string;
  users: number;
  activeRides: number;
  admins: number;
  bookings: number;
  created: string;
  lastActivity: string;
}

export async function createOrganization(input: {
  name: string;
  location: string;
  latitude: number;
  longitude: number;
}): Promise<Organization> {
  return {
    id: `org-${Date.now()}`,
    name: input.name,
    location: input.location,
    latitude: input.latitude,
    longitude: input.longitude,
    status: 'Active',
    users: 0,
    activeRides: 0,
    admins: 0,
    bookings: 0,
    created: new Date().toISOString(),
    lastActivity: new Date().toISOString(),
  };
}

export async function updateOrganization(id: string, status: string): Promise<Organization> {
  const response = await api(`/api/organizations/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: status.toLowerCase() }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'Could not update organization.');
  return data;
}

export const useOrganizations = () => {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(staffRows<Record<string, unknown>>('demo'))
      .then(() => {
        if (cancelled) return;
        setOrganizations([
          { id: 'org-miet', name: 'MIET Campus', location: 'Jammu', latitude: null, longitude: null, status: 'Active', users: 180, activeRides: 12, admins: 3, bookings: 48, created: '2026-10-01T00:00:00Z', lastActivity: '2026-11-23T10:00:00Z' },
          { id: 'org-niet', name: 'NIET Jammu', location: 'Jammu', latitude: null, longitude: null, status: 'Active', users: 140, activeRides: 9, admins: 2, bookings: 36, created: '2026-09-15T00:00:00Z', lastActivity: '2026-11-23T09:30:00Z' },
          { id: 'org-gcet', name: 'GCET Jammu', location: 'Jammu', latitude: null, longitude: null, status: 'Active', users: 125, activeRides: 7, admins: 2, bookings: 29, created: '2026-08-20T00:00:00Z', lastActivity: '2026-11-23T08:45:00Z' },
        ]);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setOrganizations([]);
          setError(err instanceof Error ? err.message : 'Could not load organizations.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { organizations, loading, error };
};
