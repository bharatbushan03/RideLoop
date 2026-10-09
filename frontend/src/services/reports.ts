import { useEffect, useState } from 'react';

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

export const useReports = (org?: string) => {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/reports?org=${org || ''}`)
      .then((res) => res.json())
      .then((data) => setReports(data))
      .finally(() => setLoading(false));
  }, [org]);

  return { reports, loading };
};