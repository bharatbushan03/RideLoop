import { useEffect, useState } from 'react';
export const useReports = (org) => {
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        fetch(`/api/reports?org=${org || ''}`)
            .then((res) => res.json())
            .then((data) => setReports(data))
            .finally(() => setLoading(false));
    }, [org]);
    return { reports, loading };
};
