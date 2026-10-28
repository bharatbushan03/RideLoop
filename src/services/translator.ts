import { apiJson, ApiError } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type {
  TranslationMessage, TranslationTurn, TranslatorAvailability, TranslatorSession, TranslatorStart,
} from '@/types/translator';

function path(rideId: string) { return `/api/mobile/rides/${encodeURIComponent(rideId)}/translator`; }

export function fetchTranslatorAvailability(rideId: string, signal?: AbortSignal) {
  return apiJson<TranslatorAvailability>(path(rideId), { signal });
}
export function startTranslatorSession(rideId: string, input: TranslatorStart, signal: AbortSignal) {
  return apiJson<TranslatorSession>(`${path(rideId)}/sessions`, { method: 'POST', body: JSON.stringify(input), signal });
}
export function translatorHeartbeat(rideId: string, id: string, signal: AbortSignal) {
  return apiJson<TranslatorSession>(`${path(rideId)}/sessions/${encodeURIComponent(id)}/heartbeat`, { method: 'POST', signal });
}
export async function endTranslatorSession(rideId: string, id: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try { await apiJson(`${path(rideId)}/sessions/${encodeURIComponent(id)}`, { method: 'DELETE', signal: controller.signal }); }
  finally { clearTimeout(timer); }
}
export function sendTranslationTurn(rideId: string, id: string, turn: TranslationTurn, signal: AbortSignal) {
  return apiJson<TranslationMessage>(`${path(rideId)}/sessions/${encodeURIComponent(id)}/turns`, { method: 'POST', body: JSON.stringify(turn), signal });
}

export function isTranslationMessage(value: unknown): value is TranslationMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as TranslationMessage;
  return typeof message.id === 'string' && message.id.length <= 64 &&
    typeof message.requestId === 'string' && ['driver', 'rider'].includes(message.speaker) &&
    typeof message.sourceText === 'string' && message.sourceText.length <= 2000 &&
    typeof message.translatedText === 'string' && message.translatedText.length <= 2000 &&
    typeof message.createdAt === 'string' && Number.isFinite(Date.parse(message.createdAt)) &&
    typeof message.sourceLanguage === 'string' && typeof message.targetLanguage === 'string' &&
    (message.audio == null || (message.audio.encoding === 'pcm_s16le' && message.audio.sampleRate === 16000 &&
      typeof message.audio.base64 === 'string' && message.audio.base64.length <= 342_000));
}

/** Supabase's existing realtime connection, with database-authorized private topics. */
export function connectTranslator(
  session: TranslatorSession,
  onMessage: (message: TranslationMessage) => void,
  onDisconnect: () => void,
  signal: AbortSignal,
): Promise<() => void> {
  return new Promise((resolve, reject) => {
    let subscribed = false;
    let closed = false;
    const channel = supabase.channel(session.topic, { config: { private: true } });
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      supabase.removeChannel(channel).catch(() => undefined);
    };
    const abort = () => { cleanup(); reject(new ApiError('Translator connection stopped.', 0)); };
    const timer = setTimeout(() => {
      cleanup(); reject(new ApiError('Could not connect the live translator. Please retry.', 0));
    }, 10_000);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) { abort(); return; }
    channel.on('broadcast', { event: 'translation' }, ({ payload }) => {
      if (!closed && isTranslationMessage(payload) && payload.requestId === session.requestId) onMessage(payload);
    }).subscribe((status) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') {
        subscribed = true;
        clearTimeout(timer);
        resolve(cleanup);
      } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
        cleanup();
        if (subscribed) onDisconnect();
        else reject(new ApiError('The live translator connection is unavailable. Please retry.', 0));
      }
    });
  });
}
