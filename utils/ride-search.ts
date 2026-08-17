import type { RideSearchFilters, RideSortOption } from '@/types/rides';
import type { SelectedLocation } from '@/types/location';
import { isDateInPast, isValidDateInput, isValidTimeInput } from '@/utils/ride-validation';
import { isValidCoordinates } from '@/utils/rides';
import { formatDistance } from '@/utils/route';

const MS_PER_MINUTE = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type SearchDraft = {
  start: SelectedLocation | null;
  end: SelectedLocation | null;
  /** Local date YYYY-MM-DD — required */
  departureDate: string;
  /** Local 24-hour time HH:MM — optional; empty means any time that day */
  departureTime: string;
};

export type SearchField = 'start' | 'end' | 'date' | 'time';
export type SearchDraftErrors = Partial<Record<SearchField, string>>;

/**
 * Builds the departure time window for a search.
 * - Empty time or null windowMinutes → the whole selected day.
 * - Otherwise ±windowMinutes around the preferred time.
 * The window start is clamped to now so past rides are never requested.
 * Returns null when the inputs are invalid or the whole window has already passed.
 */
export function buildDepartureWindow(
  dateInput: string,
  timeInput: string,
  windowMinutes: number | null,
): { from: string; to: string | null } | null {
  const date = dateInput.trim();
  if (!isValidDateInput(date) || isDateInPast(date)) {
    return null;
  }

  const startOfDay = new Date(`${date}T00:00:00`);

  const time = timeInput.trim();
  if (time === '' || windowMinutes == null) {
    const from = startOfDay.getTime() > Date.now() ? startOfDay : new Date();
    return {
      from: from.toISOString(),
      to: new Date(startOfDay.getTime() + DAY_MS - 1).toISOString(),
    };
  }

  if (!isValidTimeInput(time) || !Number.isFinite(windowMinutes) || windowMinutes <= 0) {
    return null;
  }

  const preferred = new Date(`${date}T${time}:00`).getTime();
  const fromMs = Math.max(preferred - windowMinutes * MS_PER_MINUTE, Date.now());
  const toMs = preferred + windowMinutes * MS_PER_MINUTE;

  if (fromMs >= toMs) {
    return null;
  }

  return { from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString() };
}

export function validateSearchDraft(draft: SearchDraft): SearchDraftErrors {
  const errors: SearchDraftErrors = {};

  if (!draft.start) {
    errors.start = 'Select a validated start location.';
  } else if (!isValidCoordinates(draft.start.latitude, draft.start.longitude)) {
    errors.start = 'Start location coordinates are invalid.';
  }

  if (!draft.end) {
    errors.end = 'Select a validated destination.';
  } else if (!isValidCoordinates(draft.end.latitude, draft.end.longitude)) {
    errors.end = 'Destination coordinates are invalid.';
  }

  if (!isValidDateInput(draft.departureDate)) {
    errors.date = 'Enter a valid date (YYYY-MM-DD).';
  } else if (isDateInPast(draft.departureDate)) {
    errors.date = 'Departure date cannot be in the past.';
  }

  const time = draft.departureTime.trim();
  if (time !== '' && !isValidTimeInput(time)) {
    errors.time = 'Enter a valid time (HH:MM, 24-hour) or leave blank for any time that day.';
  }

  if (Object.keys(errors).length === 0 && time !== '') {
    const window = buildDepartureWindow(draft.departureDate, time, 1);
    if (window === null) {
      errors.time = 'That departure time has already passed — pick a later time or date.';
    }
  }

  return errors;
}

/**
 * Turns a validated draft into server-ready filters, or null when incomplete.
 * One radius is used for both the start point and the destination.
 */
export function buildSearchFilters(
  draft: SearchDraft,
  windowMinutes: number | null,
  radiusKm: number,
  sortBy: RideSortOption,
): RideSearchFilters | null {
  if (!draft.start || !draft.end) {
    return null;
  }

  if (
    !isValidCoordinates(draft.start.latitude, draft.start.longitude) ||
    !isValidCoordinates(draft.end.latitude, draft.end.longitude)
  ) {
    return null;
  }

  const window = buildDepartureWindow(draft.departureDate, draft.departureTime, windowMinutes);
  if (window === null) {
    return null;
  }

  return {
    startLat: draft.start.latitude,
    startLng: draft.start.longitude,
    endLat: draft.end.latitude,
    endLng: draft.end.longitude,
    startRadiusKm: radiusKm,
    endRadiusKm: radiusKm,
    departureFrom: window.from,
    departureTo: window.to,
    sortBy,
  };
}

/** "~4.7 km" style straight-line match label; null when distance is unknown. */
export function formatMatchDistance(km: number | null): string | null {
  if (km == null || !Number.isFinite(km) || km < 0) {
    return null;
  }
  return `~${formatDistance(Math.round(km * 1000))}`;
}
