import { useCallback, useState } from 'react';

import { mapsService } from '@/services/maps';
import type { PlacePrediction } from '@/types';

export function usePlaceAutocomplete() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlacePrediction[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const search = useCallback(async (nextQuery: string) => {
    setQuery(nextQuery);
    if (nextQuery.trim().length < 2) {
      setResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const predictions = await mapsService.autocomplete(nextQuery);
      setResults(predictions);
    } finally {
      setIsSearching(false);
    }
  }, []);

  return {
    query,
    results,
    isSearching,
    search,
    isMapsConfigured: mapsService.isConfigured(),
  };
}
