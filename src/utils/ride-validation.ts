import { directionLabel } from '@/constants/miet';
import type { SelectedLocation } from '@/types/location';
import type { CreateRideInput } from '@/types/rides';
import { getOrganizationTransportHub } from '@/services/tenant';
import { isValidCoordinates } from '@/utils/rides';

export const MIN_SEATS = 1;
export const MAX_SEATS = 6;

export type RideDraft = {
  start: SelectedLocation | null;
  end: SelectedLocation | null;
  /** Local date in YYYY-MM-DD */
  departureDate: string;
  /** Local 24-hour time in HH:MM */
  departureTime: string;
  seatsInput: string;
  isFree: boolean;
  priceInput: string;
  direction: 'to_miet' | 'from_miet' | null;
  startLabel: string;
};

export type RideDraftField =
  'start' | 'end' | 'departureDate' | 'departureTime' | 'seats' | 'price';

export type RideDraftErrors = Partial<Record<RideDraftField, string>>;

/** Gets the transport hub coordinates for the user's organization. */
function directionChoice(organizationName?: string | null): string {
  return `${directionLabel('to_miet', organizationName)} or ${directionLabel('from_miet', organizationName)}`;
}

export async function getHubCoords(organizationId: string | null): Promise<{
  latitude: number | null;
  longitude: number | null;
  organizationName: string | null;
}> {
  if (!organizationId) {
    return { latitude: null, longitude: null, organizationName: null };
  }

  const hub = await getOrganizationTransportHub(organizationId);
  return {
    latitude: hub?.latitude ?? null,
    longitude: hub?.longitude ?? null,
    organizationName: hub?.name ?? null,
  };
}

/** Validates that the destination/origin matches the user's organization transport hub. */
export function validateHubLocation(
  latitude: number,
  longitude: number,
  hubLatitude: number | null,
  hubLongitude: number | null,
  isStart: boolean,
): string | null {
  if (hubLatitude == null || hubLongitude == null) {
    return null; // No hub configured, skip validation
  }

  const hubLatMatch = Math.abs(latitude - hubLatitude) < 0.01;
  const hubLngMatch = Math.abs(longitude - hubLongitude) < 0.01;

  if (!hubLatMatch || !hubLngMatch) {
    if (isStart) {
      return 'Start location must be at the organization transport hub.';
    }
    return 'Destination must be at the organization transport hub.';
  }

  return null;
}

export function isValidDateInput(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    return false;
  }

  const year = Number.parseInt(match[1] ?? '', 10);
  const month = Number.parseInt(match[2] ?? '', 10);
  const day = Number.parseInt(match[3] ?? '', 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
  );
}

export function isDateInPast(dateInput: string): boolean {
  const parsed = new Date(`${dateInput.trim()}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return parsed.getTime() < today.getTime();
}

export function isValidTimeInput(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return false;
  }

  const hours = Number.parseInt(match[1] ?? '', 10);
  const minutes = Number.parseInt(match[2] ?? '', 10);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local calendar date as YYYY-MM-DD. */
export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Local clock time as HH:MM (24-hour). */
export function formatLocalTime(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** How far ahead a new departure clock starts. */
export const DEFAULT_DEPARTURE_LEAD_HOURS = 3;

/**
 * Opening values for a new departure.
 * The calendar starts on today, and the clock is the current local time plus 3 hours.
 * If that clock time is after midnight, the date moves with it so the departure stays ahead.
 */
export function defaultDepartureSchedule(now = new Date()): { date: string; time: string } {
  const departure = new Date(now.getTime() + DEFAULT_DEPARTURE_LEAD_HOURS * 60 * 60 * 1000);
  return { date: formatLocalDate(departure), time: formatLocalTime(departure) };
}

/**
 * Combines a local date + time into an ISO instant.
 * Returns null when either input is invalid or the instant is not in the future.
 */
export function parseDepartureDateTime(dateInput: string, timeInput: string): string | null {
  const date = dateInput.trim();
  const time = timeInput.trim();

  if (!isValidDateInput(date) || !isValidTimeInput(time)) {
    return null;
  }

  const parsed = new Date(`${date}T${time}:00`);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
    return null;
  }

  return parsed.toISOString();
}

/** Whole number of seats within [MIN_SEATS, MAX_SEATS], or null when invalid. */
export function parseSeatsInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }

  const seats = Number.parseInt(trimmed, 10);
  if (seats < MIN_SEATS || seats > MAX_SEATS) {
    return null;
  }

  return seats;
}

/** Non-negative price rounded to at most 2 decimal places, or null when invalid. */
export function parsePriceInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d*\.?\d+$/.test(trimmed)) {
    return null;
  }

  const price = Number(trimmed);
  if (!Number.isFinite(price) || price < 0) {
    return null;
  }

  if (Math.round(price * 100) / 100 !== price) {
    return null;
  }

  return price;
}

export async function validateRideDraft(
  draft: RideDraft,
  organizationId?: string,
): Promise<RideDraftErrors> {
  const errors: RideDraftErrors = {};
  const {
    latitude: hubLat,
    longitude: hubLng,
    organizationName,
  } = await getHubCoords(organizationId ?? null);

  if (!draft.direction) {
    errors.start = `Please select a direction (${directionChoice(organizationName)}).`;
    return errors;
  }

  if (draft.direction === 'to_miet') {
    if (!draft.start) {
      errors.start = 'Please select your starting location.';
    } else if (!isValidCoordinates(draft.start.latitude, draft.start.longitude)) {
      errors.start = 'Start location coordinates are invalid.';
    }

    if (!draft.end) {
      errors.end = `The organization hub is the fixed destination for rides ${directionLabel('to_miet', organizationName)}.`;
    } else {
      const hubError = validateHubLocation(
        draft.end.latitude,
        draft.end.longitude,
        hubLat,
        hubLng,
        false,
      );
      if (hubError) {
        errors.end = hubError;
      }
    }
  } else if (draft.direction === 'from_miet') {
    if (!draft.start) {
      errors.start = `The organization hub is the fixed starting point for rides ${directionLabel('from_miet', organizationName)}.`;
    } else {
      const hubError = validateHubLocation(
        draft.start.latitude,
        draft.start.longitude,
        hubLat,
        hubLng,
        true,
      );
      if (hubError) {
        errors.start = hubError;
      }
    }

    if (!draft.end) {
      errors.end = 'Please select your destination.';
    } else if (!isValidCoordinates(draft.end.latitude, draft.end.longitude)) {
      errors.end = 'Destination coordinates are invalid.';
    }
  } else {
    // No direction selected - validate start and end as regular locations
    if (!draft.start) {
      errors.start = 'Please select your starting location.';
    } else if (!isValidCoordinates(draft.start.latitude, draft.start.longitude)) {
      errors.start = 'Start location coordinates are invalid.';
    }

    if (!draft.end) {
      errors.end = 'Please select your destination.';
    } else if (!isValidCoordinates(draft.end.latitude, draft.end.longitude)) {
      errors.end = 'Destination coordinates are invalid.';
    }
  }

  if (!isValidDateInput(draft.departureDate)) {
    errors.departureDate = 'Choose a departure date.';
  } else if (isDateInPast(draft.departureDate)) {
    errors.departureDate = 'Departure date cannot be in the past.';
  }

  if (!isValidTimeInput(draft.departureTime)) {
    errors.departureTime = 'Choose a departure time.';
  } else if (
    isValidDateInput(draft.departureDate) &&
    parseDepartureDateTime(draft.departureDate, draft.departureTime) === null
  ) {
    errors.departureTime = 'Departure must be in the future.';
  }

  const seatsText = draft.seatsInput.trim();
  if (seatsText === '') {
    errors.seats = 'Enter the number of seats available.';
  } else if (!/^\d+$/.test(seatsText)) {
    errors.seats = 'Seats must be a whole number.';
  } else if (Number.parseInt(seatsText, 10) < MIN_SEATS) {
    errors.seats = `Seats available must be at least ${MIN_SEATS}.`;
  } else if (Number.parseInt(seatsText, 10) > MAX_SEATS) {
    errors.seats = `At most ${MAX_SEATS} seats per ride.`;
  }

  if (!draft.isFree) {
    const priceText = draft.priceInput.trim();
    if (priceText === '') {
      errors.price = 'Enter a price per km or mark the ride as free.';
    } else {
      const price = Number(priceText);
      if (!Number.isFinite(price)) {
        errors.price = 'Enter a valid price per km.';
      } else if (price < 0) {
        errors.price = 'Price per km cannot be negative.';
      } else if (parsePriceInput(priceText) === null) {
        errors.price = 'Price per km allows at most 2 decimal places.';
      }
    }
  }

  return errors;
}

export function hasRideDraftErrors(errors: RideDraftErrors): boolean {
  return Object.keys(errors).length > 0;
}

/**
 * Builds a normalized CreateRideInput from a draft.
 * Throws when the draft is invalid — callers should validate first.
 */
export async function buildCreateRideInput(
  draft: RideDraft,
  vehicleMake?: string,
  vehicleModel?: string,
  vehiclePlate?: string,
): Promise<CreateRideInput> {
  if (!draft.direction) {
    throw new Error(`Please select a direction (${directionChoice()}).`);
  }

  if (!draft.start || !draft.end) {
    throw new Error('Select validated start and destination locations.');
  }

  const departureTime = parseDepartureDateTime(draft.departureDate, draft.departureTime);
  if (!departureTime) {
    throw new Error('Departure must be a valid future date and time.');
  }

  const seatsAvailable = parseSeatsInput(draft.seatsInput);
  if (seatsAvailable == null) {
    throw new Error(
      `Seats available must be a whole number between ${MIN_SEATS} and ${MAX_SEATS}.`,
    );
  }

  const pricePerKm = draft.isFree ? null : parsePriceInput(draft.priceInput);
  if (!draft.isFree && pricePerKm == null) {
    throw new Error('Enter a valid price per km or mark the ride as free.');
  }

  // Note: hub validation is handled by assertValidRideInput

  return {
    startLabel: draft.startLabel,
    startLat: draft.start.latitude,
    startLng: draft.start.longitude,
    endLabel: draft.end.label,
    endLat: draft.end.latitude,
    endLng: draft.end.longitude,
    departureTime,
    seatsAvailable,
    isFree: draft.isFree,
    pricePerKm: draft.isFree ? null : pricePerKm,
    direction: draft.direction,
    vehicleMake: vehicleMake ?? undefined,
    vehicleModel: vehicleModel ?? undefined,
    vehiclePlate: vehiclePlate ?? undefined,
  };
}

/**
 * App-layer guard run before any ride write. Mirrors the database rules so the
 * UI never depends on a round-trip to discover an invalid ride.
 */
export async function assertValidRideInput(
  input: CreateRideInput,
  organizationId?: string,
): Promise<void> {
  const {
    latitude: hubLat,
    longitude: hubLng,
    organizationName,
  } = await getHubCoords(organizationId ?? null);

  if (!input.direction) {
    throw new Error(`Direction (${directionChoice(organizationName)}) is required.`);
  }

  if (!input.startLabel.trim() || !input.endLabel.trim()) {
    throw new Error('Start and destination are required.');
  }

  if (
    !isValidCoordinates(input.startLat, input.startLng) ||
    !isValidCoordinates(input.endLat, input.endLng)
  ) {
    throw new Error('Locations must have valid coordinates.');
  }

  if (input.direction === 'to_miet') {
    const hubError = validateHubLocation(input.endLat, input.endLng, hubLat, hubLng, false);
    if (hubError) {
      throw new Error(hubError);
    }
  } else if (input.direction === 'from_miet') {
    const hubError = validateHubLocation(input.startLat, input.startLng, hubLat, hubLng, true);
    if (hubError) {
      throw new Error(hubError);
    }
  }

  const departure = new Date(input.departureTime);
  if (Number.isNaN(departure.getTime())) {
    throw new Error('Departure time is invalid.');
  }
  if (departure.getTime() <= Date.now()) {
    throw new Error('Departure time must be in the future.');
  }

  if (
    !Number.isInteger(input.seatsAvailable) ||
    input.seatsAvailable < MIN_SEATS ||
    input.seatsAvailable > MAX_SEATS
  ) {
    throw new Error(
      `Seats available must be a whole number between ${MIN_SEATS} and ${MAX_SEATS}.`,
    );
  }

  if (input.isFree) {
    if (input.pricePerKm != null) {
      throw new Error('Free rides cannot have a price per km.');
    }
  } else if (input.pricePerKm == null || input.pricePerKm < 0) {
    throw new Error('Price per km cannot be negative or missing.');
  }
}

/** Splits an ISO instant into local YYYY-MM-DD and HH:MM for form prefill. */
export function splitDepartureTime(iso: string): { date: string; time: string } {
  const parsed = new Date(iso);
  return { date: formatLocalDate(parsed), time: formatLocalTime(parsed) };
}

/** Rebuilds a SelectedLocation from a stored ride for form prefill. */
export function locationFromRide(
  placeId: string,
  label: string,
  latitude: number,
  longitude: number,
): SelectedLocation {
  return { placeId, label, latitude, longitude, source: 'geocode' };
}
