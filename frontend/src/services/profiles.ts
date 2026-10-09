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

export const useProfiles = (org?: string) => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/profiles?org=${org || ''}`)
      .then((res) => res.json())
      .then((data) => setProfiles(data))
      .finally(() => setLoading(false));
  }, [org]);

  return { profiles, loading };
};