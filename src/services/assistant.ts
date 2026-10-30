import { apiJson, ApiError } from '@/lib/api';
import type {
  AssistantConfirmation,
  AssistantInput,
  AssistantLocationRequest,
  AssistantReply,
  AssistantRideCard,
} from '@/types/assistant';

function rideCards(value: unknown): AssistantRideCard[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const rides = value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const ride = item as AssistantRideCard;
    if (!Number.isInteger(ride.index) || ride.index < 1 || typeof ride.driverName !== 'string' || typeof ride.pickup !== 'string') {
      return [];
    }
    return [ride];
  });
  return rides.length ? rides.slice(0, 5) : undefined;
}

function locationRequest(value: unknown): AssistantLocationRequest | null {
  if (!value || typeof value !== 'object') return null;
  const request = value as AssistantLocationRequest;
  if ((request.field !== 'pickup' && request.field !== 'destination') || typeof request.reason !== 'string') return null;
  return { field: request.field, reason: request.reason.slice(0, 200) };
}

function confirmation(value: unknown): AssistantConfirmation | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as AssistantConfirmation;
  if (!['booking', 'cancel', 'date'].includes(item.kind) || typeof item.summary !== 'string') return null;
  return { kind: item.kind, summary: item.summary.slice(0, 500) };
}

export async function sendAssistantMessage(
  input: AssistantInput,
  signal?: AbortSignal,
): Promise<AssistantReply> {
  const reply = await apiJson<AssistantReply>('/api/mobile/assistant/messages', {
    method: 'POST', body: JSON.stringify(input), signal,
  });
  if (typeof reply.message !== 'string' || !reply.message.trim() || reply.message.length > 4000) {
    throw new ApiError('The assistant returned an unusable answer. Please try again.', 502);
  }
  const booking = reply.booking && typeof reply.booking.status === 'string'
    ? { status: reply.booking.status, summary: String(reply.booking.summary || '').slice(0, 200) }
    : null;
  return {
    message: reply.message.trim(),
    createdAt: typeof reply.createdAt === 'string' ? reply.createdAt : new Date().toISOString(),
    rides: rideCards(reply.rides),
    locationRequest: locationRequest(reply.locationRequest),
    confirmation: confirmation(reply.confirmation),
    booking,
  };
}
