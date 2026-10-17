import { useEffect, useState } from 'react';

import { staffRows, titleCase } from '../lib/staff';

export interface Report {
  id: string;
  reporter: string;
  target: string;
  type: string;
  priority: string;
  status: string;
  created: string;
  assignedTo: string;
  org: string;
  description: string;
}

export const useReports = (_org?: string) => {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    staffRows<Record<string, unknown>>('admin_list_reports')
      .then((rows) => {
        if (cancelled) return;
        setReports(
          rows.map((row) => ({
            id: String(row.report_id || ''),
            reporter: String(row.reporter_name || 'Unknown'),
            target: String(row.reported_user_name || 'Unknown'),
            type: String(row.reason || 'Other'),
            priority: '—',
            status: titleCase(row.status || 'open'),
            created: String(row.created_at || ''),
            assignedTo: String(row.resolved_by_name || 'Unassigned'),
            org: '—',
            description: String(row.details || row.reason || ''),
          })),
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setReports([]);
          setError(err instanceof Error ? err.message : 'Could not load reports.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { reports, loading, error };
};
