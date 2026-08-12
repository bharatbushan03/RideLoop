import { useCallback, useRef, useState } from 'react';

import { createPlacesSessionToken } from '@/services/maps/session';
import { mapsService } from '@/services/maps';
import { mapsErrorMessage } from '@/services/maps/errors';
import type { PlacePrediction } from '@/types';
import type { SelectedLocation } from '@/types/location';

export function useLocationAutocomplete() {
  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionTokenRef = useRef(createPlacesSessionToken());

  const search = useCallback(async (nextQuery: string) => {
    setQuery(nextQuery);
    setError(null);

    if (nextQuery.trim().length < 2) {
      setPredictions([]);
      return;
    }

    if (!mapsService.isConfigured()) {
      setPredictions([]);
      setError(
        mapsService.isMock
          ? null
          : 'Maps is not configured. Add EXPO_PUBLIC_AZURE_MAPS_KEY or set EXPO_PUBLIC_MAPS_USE_MOCK=true.',
      );
      return;
    }

    setIsSearching(true);
    try {
      const results = await mapsService.autocomplete(nextQuery, sessionTokenRef.current);
      setPredictions(results);
    } catch (err) {
      setPredictions([]);
      setError(mapsErrorMessage(err));
    } finally {
      setIsSearching(false);
    }
  }, []);

  const resolveSelection = useCallback(
    async (prediction: PlacePrediction): Promise<SelectedLocation> => {
      setIsResolving(true);
      setError(null);
      try {
        const location = await mapsService.resolveLocation(
          prediction.primaryText,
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
