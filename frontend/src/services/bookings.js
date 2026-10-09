import { useEffect, useState } from 'react';
export const useBookings = (org) => {
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        fetch(`/api/bookings?org=${org || ''}`)
            .then((res) => res.json())
            .then((data) => setBookings(data))
            .finally(() => setLoading(false));
    }, [org]);
    return { bookings, loading };
};
