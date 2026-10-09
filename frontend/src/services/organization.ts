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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/organizations', { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(data)) throw new Error(data?.error || 'Could not load organizations.');
        return data;
      })
      .then((data) =>
        setOrganizations(
          data.map((organization: Record<string, unknown>) => ({
            id: String(organization.id || ''),
            name: String(organization.name || 'Unnamed organization'),
            location: String(
              organization.location ||
                (organization.config as { location?: string } | undefined)?.location ||
                '—',
            ),
            status: String(organization.status || 'Active'),
            users: Number(organization.users || 0),
            activeRides: Number(organization.activeRides || organization.active_rides || 0),
            admins: Number(organization.admins || 0),
            bookings: Number(organization.bookings || 0),
            created: String(organization.created || organization.created_at || ''),
            lastActivity: String(organization.lastActivity || organization.updated_at || ''),
          })),
        ),
      )
      .catch((err: unknown) => {
        if ((err as { name?: string }).name !== 'AbortError') {
          setOrganizations([]);
          setError(err instanceof Error ? err.message : 'Could not load organizations.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  return { organizations, loading, error };
};