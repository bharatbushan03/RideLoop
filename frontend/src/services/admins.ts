import { useEffect, useState } from 'react';

export interface Admin {
  id: string;
  name: string;
  email: string;
  org: string;
  role: string;
  status: string;
  lastLogin: string;
  created: string;
}

export const useAdmins = (org?: string) => {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/admins?org=${org || ''}`)
      .then((res) => res.json())
      .then((data) => setAdmins(data))
      .finally(() => setLoading(false));
  }, [org]);

  return { admins, loading };
};