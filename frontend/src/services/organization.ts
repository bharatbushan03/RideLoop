import { useEffect, useState } from 'react';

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
  const response = await fetch('/api/organizations/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: input.name.trim(),
      transport_hub: input.location.trim(),
      transport_hub_lat: input.latitude,
      transport_hub_lng: input.longitude,
      config: { location: input.location.trim() },
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'Could not create organization.');
  return data;
}

export async function updateOrganization(id: string, status: string): Promise<Organization> {
  const response = await fetch(`/api/organizations/${encodeURIComponent(id)}`, {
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
            latitude:
              typeof organization.transport_hub_lat === 'number'
                ? organization.transport_hub_lat
                : null,
            longitude:
              typeof organization.transport_hub_lng === 'number'
                ? organization.transport_hub_lng
                : null,
            status: String(organization.status || 'active').replace(/^./, (char) => char.toUpperCase()),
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