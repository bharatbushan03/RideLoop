import { useEffect, useState } from 'react';

import { staffRows, titleCase } from '../lib/staff';
import { api } from '../lib/api';

export interface Profile {
  id: string;
  name: string;
  org: string;
  email: string;
  phone: string;
  role: string;
  status: string;
}

export async function createProfile(profile: {
  full_name: string;
  email: string;
  phone?: string;
  organization_id: string;
}): Promise<Profile> {
  const response = await api('/api/profiles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || 'Could not create user.');
  }
  return response.json();
}

export const useProfiles = (org?: string) => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    staffRows<Record<string, unknown>>('admin_list_users')
      .then((rows) => {
        if (cancelled) return;
        const mapped = rows.map((row) => ({
          id: String(row.user_id || ''),
          name: String(row.full_name || 'Unknown'),
          org: '—',
          email: '',
          phone: '',
          role: titleCase(row.role || row.role_hint || 'rider'),
          status: titleCase(row.account_status || 'active'),
        }));
        setProfiles(org ? mapped.filter((row) => row.org === org) : mapped);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setProfiles([]);
          setError(err instanceof Error ? err.message : 'Could not load users.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [org]);

  return { profiles, loading, error };
};
