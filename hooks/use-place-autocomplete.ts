import { useCallback, useState } from 'react';

import { mapsService } from '@/services/maps';
import { mapsErrorMessage } from '@/services/maps/errors';
import type { PlacePrediction } from '@/types';

/** @deprecated Prefer useLocationAutocomplete for validated location selection. */
export function usePlaceAutocomplete() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlacePrediction[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback(async (nextQuery: string) => {
    setQuery(nextQuery);
    setError(null);
    if (nextQuery.trim().length < 2) {
      setResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const predictions = await mapsService.autocomplete(nextQuery);
      setResults(predictions);
    } catch (err) {
      setResults([]);
      setError(mapsErrorMessage(err));
    } finally {
      setIsSearching(false);
    }
  }, []);

  return {
    query,
    results,
    isSearching,
    error,
    search,
    isMapsConfigured: mapsService.isConfigured(),
    isMock: mapsService.isMock,
  };
}
