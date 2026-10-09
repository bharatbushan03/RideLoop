import { useEffect, useState } from 'react';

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
  const response = await fetch('/api/profiles', {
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
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const query = org ? `?org=${encodeURIComponent(org)}` : '';
    fetch(`/api/profiles${query}`, { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || 'Could not load users.');
        }
        if (!Array.isArray(data)) {
          throw new Error('The users response was invalid.');
        }
        return data;
      })
      .then((data) =>
        setProfiles(
          data.map((profile: Record<string, unknown>) => ({
            id: String(profile.id || ''),
            name: String(profile.name || profile.full_name || 'Unknown'),
            org: String(profile.org || profile.organization_id || 'Unknown'),
            email: String(profile.email || ''),
            phone: String(profile.phone || ''),
            role: String(profile.role || profile.role_hint || 'Rider'),
            status: String(profile.status || profile.account_status || 'Active'),
          })),
        ),
      )
      .catch((err: unknown) => {
        if ((err as { name?: string }).name !== 'AbortError') {
          setProfiles([]);
          setError(err instanceof Error ? err.message : 'Could not load users.');
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [org]);

  return { profiles, loading, error };
};