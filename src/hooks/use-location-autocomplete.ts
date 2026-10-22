import { useCallback, useRef, useState } from 'react';

import { mapsService } from '@/services/maps';
import { mapsErrorMessage } from '@/services/maps/errors';
import { createPlacesSessionToken } from '@/services/maps/session';
import type { PlacePrediction } from '@/types';
import type { SelectedLocation } from '@/types/location';

export function useLocationAutocomplete() {
  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionTokenRef = useRef(createPlacesSessionToken());
  const latestQueryRef = useRef('');

  const search = useCallback(async (nextQuery: string) => {
    latestQueryRef.current = nextQuery;
    setQuery(nextQuery);
    setError(null);

    if (nextQuery.trim().length < 2) {
      setPredictions([]);
      return;
    }

    if (!mapsService.isConfigured()) {
      setPredictions([]);
      setError(mapsService.isMock ? null : 'OpenStreetMap search is unavailable.');
      return;
    }

    setIsSearching(true);
    try {
      const results = await mapsService.autocomplete(nextQuery, sessionTokenRef.current);
      if (latestQueryRef.current !== nextQuery) return;
      setPredictions(results);
    } catch (err) {
      if (latestQueryRef.current !== nextQuery) return;
      setPredictions([]);
      setError(mapsErrorMessage(err));
    } finally {
      if (latestQueryRef.current === nextQuery) {
        setIsSearching(false);
      }
    }
  }, []);

  const resolveSelection = useCallback(
    async (prediction: PlacePrediction): Promise<SelectedLocation> => {
      setIsResolving(true);
      setError(null);
      try {
        const location = await mapsService.resolveLocation(
          prediction.description || prediction.primaryText,
          prediction.placeId,
        );
        setQuery(location.label);
        setPredictions([]);
        sessionTokenRef.current = createPlacesSessionToken();
        return location;
      } catch (err) {
        const message = mapsErrorMessage(err);
        setError(message);
        throw err;
      } finally {
        setIsResolving(false);
      }
    },
    [],
  );

  const resetSession = useCallback(() => {
    sessionTokenRef.current = createPlacesSessionToken();
    setPredictions([]);
    setError(null);
  }, []);

  return {
    query,
    setQuery,
    predictions,
    isSearching,
    isResolving,
    error,
    search,
    resolveSelection,
    resetSession,
    providerKind: mapsService.providerKind,
    isMock: mapsService.isMock,
    isConfigured: mapsService.isConfigured(),
  };
}
