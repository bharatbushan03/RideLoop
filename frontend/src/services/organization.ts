import { useEffect, useState } from 'react';

import { api } from '../lib/api';
import { staffRows, titleCase } from '../lib/staff';
import { supabase } from '../lib/supabase';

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
  const { data, error } = await supabase.rpc('admin_create_organization', {
    p_name: input.name.trim(),
    p_transport_hub: input.location.trim(),
    p_transport_hub_lat: input.latitude,
    p_transport_hub_lng: input.longitude,
  });
  if (error) throw new Error(error.message);
  const row = (data ?? {}) as Record<string, unknown>;
  return {
    id: String(row.id || ''),
    name: String(row.name || input.name),
    location: input.location,
    latitude: input.latitude,
    longitude: input.longitude,
    status: titleCase(row.status || 'active'),
    users: 0,
    activeRides: 0,
    admins: 0,
    bookings: 0,
    created: String(row.created_at || ''),
    lastActivity: String(row.updated_at || ''),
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
    Promise.all([
      supabase.from('organizations').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, organization_id'),
      staffRows<Record<string, unknown>>('admin_list_rides'),
      staffRows<Record<string, unknown>>('admin_list_ride_requests'),
      staffRows<Record<string, unknown>>('admin_list_users'),
    ])
      .then(([orgs, people, rides, requests, users]) => {
        if (cancelled) return;
        if (orgs.error) throw new Error(orgs.error.message);
        const rows = orgs.data ?? [];
        const single = rows.length === 1;
        const staff = users.filter((user) => user.role === 'admin' || user.role === 'moderator');
        setOrganizations(
          rows.map((organization) => ({
            id: String(organization.id || ''),
            name: String(organization.name || 'Unnamed organization'),
            location: String(
              organization.transport_hub ||
                (organization.config as { location?: string } | null)?.location ||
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
            status: titleCase(organization.status || 'active'),
            users: (people.data ?? []).filter(
              (person) => person.organization_id === organization.id,
            ).length,
            activeRides: single ? rides.filter((ride) => ride.status === 'active').length : 0,
            admins: single ? staff.length : 0,
            bookings: single ? requests.length : 0,
            created: String(organization.created_at || ''),
            lastActivity: String(organization.updated_at || ''),
          })),
        );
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
