import type { RideRequestStatus, RideStatus } from '@/types/database';

export function formatRideRoute(startLabel: string, endLabel: string): string {
  return `${startLabel} → ${endLabel}`;
}

export function formatPricePerKm(isFree: boolean, pricePerKm: number | null): string {
  if (isFree || pricePerKm == null) {
    return 'Free ride';
  }
  return `₹${pricePerKm.toFixed(2)}/km`;
}

export function formatRating(ratingAvg: number | null, ratingCount: number | null): string {
  if (ratingCount != null && ratingCount > 0) {
    return `${(ratingAvg ?? 0).toFixed(1)} (${ratingCount})`;
  }
  return 'No ratings yet';
}

export function firstName(fullName: string | null | undefined): string {
  const name = (fullName ?? '').trim();
  if (!name) {
    return 'GREENCOMMUTE member';
  }
  return name.split(' ')[0] ?? 'GREENCOMMUTE member';
}

export function formatDepartureTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatRelativeDeparture(iso: string): string {
  const departure = new Date(iso);
  const now = new Date();
  const diffMs = departure.getTime() - now.getTime();
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));

  if (diffMs < 0) {
    return 'Departed';
  }
  if (diffHours < 1) {
    const mins = Math.max(1, Math.round(diffMs / (1000 * 60)));
    return `In ${mins} min`;
  }
  if (diffHours < 48) {
    return `In ${diffHours} h`;
  }
  return formatDepartureTime(iso);
}

export function rideStatusLabel(status: RideStatus): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'in_progress':
      return 'In progress';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

export function requestStatusLabel(status: RideRequestStatus): string {
  switch (status) {
    case 'pending':
      return 'Pending';
    case 'accepted':
      return 'Accepted';
    case 'rejected':
      return 'Rejected';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

export function isValidCoordinates(lat: number, lng: number): boolean {
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && !(lat === 0 && lng === 0);
}

export function parseDepartureInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  if (parsed.getTime() <= Date.now()) {
    return null;
  }

  return parsed.toISOString();
}

export function parseDepartureDateOnly(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  const parsed = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString();
}

export function startOfTodayIso(): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today.toISOString();
}
