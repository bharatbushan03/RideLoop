import { useEffect, useState } from 'react';

import { staffRows, titleCase } from '../lib/staff';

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

export const useAdmins = (_org?: string) => {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    staffRows<Record<string, unknown>>('admin_list_users')
      .then((rows) => {
        if (cancelled) return;
        setAdmins(
          rows
            .filter((row) => row.role === 'admin' || row.role === 'moderator')
            .map((row) => ({
              id: String(row.user_id || ''),
              name: String(row.full_name || 'Unknown'),
              email: '',
              org: '—',
              role: titleCase(row.role),
              status: titleCase(row.account_status || 'active'),
              lastLogin: '',
              created: '',
            })),
        );
      })
      .catch(() => {
        if (!cancelled) setAdmins([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { admins, loading };
};
