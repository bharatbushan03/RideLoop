import { useEffect, useState } from 'react';
export const useRides = (org) => {
    const [rides, setRides] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        fetch(`/api/rides?org=${org || ''}`)
            .then((res) => res.json())
            .then((data) => setRides(data))
            .finally(() => setLoading(false));
    }, [org]);
    return { rides, loading };
};
