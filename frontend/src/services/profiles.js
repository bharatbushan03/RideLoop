import { useEffect, useState } from 'react';
export const useProfiles = (org) => {
    const [profiles, setProfiles] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        fetch(`/api/profiles?org=${org || ''}`)
            .then((res) => res.json())
            .then((data) => setProfiles(data))
            .finally(() => setLoading(false));
    }, [org]);
    return { profiles, loading };
};
