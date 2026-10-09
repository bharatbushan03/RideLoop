import { useEffect, useState } from 'react';
export const useAnalytics = (org) => {
    const [series, setSeries] = useState([]);
    const [orgBars, setOrgBars] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        fetch(`/api/analytics?org=${org || ''}`)
            .then((res) => res.json())
            .then((data) => {
            setSeries(data.series || []);
            setOrgBars(data.orgBars || []);
        })
            .finally(() => setLoading(false));
    }, [org]);
    return { series, orgBars, loading };
};
