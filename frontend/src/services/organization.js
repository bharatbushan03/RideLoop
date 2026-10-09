import { useEffect, useState } from 'react';
export const useOrganizations = () => {
    const [organizations, setOrganizations] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        fetch('/api/organizations')
            .then((res) => res.json())
            .then((data) => setOrganizations(data))
            .finally(() => setLoading(false));
    }, []);
    return { organizations, loading };
};
