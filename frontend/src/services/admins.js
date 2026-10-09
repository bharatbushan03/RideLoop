import { useEffect, useState } from 'react';
export const useAdmins = (org) => {
    const [admins, setAdmins] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        fetch(`/api/admins?org=${org || ''}`)
            .then((res) => res.json())
            .then((data) => setAdmins(data))
            .finally(() => setLoading(false));
    }, [org]);
    return { admins, loading };
};
