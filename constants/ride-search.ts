import type { RideSortOption } from '@/types/rides';

export const RIDE_SEARCH = {
  defaultRadiusKm: 10,
  radiusOptions: [
    { label: '5 km', km: 5 },
    { label: '10 km', km: 10 },
    { label: '20 km', km: 20 },
    { label: '50 km', km: 50 },
  ] as const,
  /** Departure flexibility around the preferred time; null = any time that day */
  timeWindowOptions: [
    { label: '±30 min', minutes: 30 },
    { label: '±1 hour', minutes: 60 },
    { label: '±2 hours', minutes: 120 },
    { label: '±4 hours', minutes: 240 },
    { label: 'Any time that day', minutes: null },
  ] as const,
  defaultTimeWindowMinutes: null,
  sortOptions: [
    { value: 'departure', label: 'Closest departure' },
    { value: 'route', label: 'Closest route' },
    { value: 'price', label: 'Lowest price' },
    { value: 'rating', label: 'Highest rated' },
  ] satisfies ReadonlyArray<{ value: RideSortOption; label: string }>,
  defaultSort: 'departure' as const,
  maxResults: 200,
} as const;

export function sortOptionLabel(value: RideSortOption): string {
  return (
    RIDE_SEARCH.sortOptions.find((option) => option.value === value)?.label ?? 'Closest departure'
  );
}
