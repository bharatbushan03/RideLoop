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
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSequenceRef = useRef(0);

  const search = useCallback((nextQuery: string) => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    const sequence = (searchSequenceRef.current += 1);
    latestQueryRef.current = nextQuery;
    setQuery(nextQuery);
    setError(null);

    if (nextQuery.trim().length < 2) {
      setPredictions([]);
      setIsSearching(false);
      return;
    }

    if (!mapsService.isConfigured()) {
      setPredictions([]);
      setError(mapsService.isMock ? null : 'Location search is unavailable.');
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchTimerRef.current = setTimeout(() => {
      void (async () => {
        try {
          const results = await mapsService.autocomplete(nextQuery, sessionTokenRef.current);
          if (searchSequenceRef.current !== sequence) return;
          setPredictions(results);
        } catch (err) {
          if (searchSequenceRef.current !== sequence) return;
          setPredictions([]);
          setError(mapsErrorMessage(err));
        } finally {
          if (searchSequenceRef.current === sequence) {
            setIsSearching(false);
          }
        }
      })();
    }, 250);
  }, []);

  const resolveSelection = useCallback(
    async (prediction: PlacePrediction): Promise<SelectedLocation> => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
      searchSequenceRef.current += 1;
      setIsSearching(false);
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
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    searchSequenceRef.current += 1;
    sessionTokenRef.current = createPlacesSessionToken();
    latestQueryRef.current = '';
    setPredictions([]);
    setIsSearching(false);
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
