import { apiJson, ApiError } from '@/lib/api';
import type { AssistantInput, AssistantReply } from '@/types/assistant';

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
  return reply;
}
