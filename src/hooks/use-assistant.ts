import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api';
import { sendAssistantMessage } from '@/services/assistant';
import type { AssistantInput, AssistantMessage } from '@/types/assistant';

export function useAssistant() {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ input: AssistantInput; id: string } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const sequence = useRef(0);

  const cancel = useCallback(() => {
    sequence.current += 1;
    controller.current?.abort();
    controller.current = null;
    setPending(false);
  }, []);
  useEffect(() => cancel, [cancel]);

  const request = useCallback(async (input: AssistantInput, id: string) => {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    const requestSequence = ++sequence.current;
    setPending(true);
    setError(null);
    setFailed({ input, id });
    const timer = setTimeout(() => abort.abort(), 35_000);
    try {
      const reply = await sendAssistantMessage(input, abort.signal);
      if (requestSequence !== sequence.current) return;
      setMessages((current) => [
        ...current.map((item) => item.id === id ? { ...item, failed: false } : item),
        { id: `${id}-reply`, role: 'assistant' as const, content: reply.message, createdAt: reply.createdAt },
      ].slice(-32));
      setFailed(null);
    } catch (requestError) {
      if (requestSequence !== sequence.current) return;
      setMessages((current) => current.map((item) => item.id === id ? { ...item, failed: true } : item));
      setError(abort.signal.aborted ? 'The assistant took too long. Please retry.' :
        requestError instanceof ApiError && requestError.status > 0 ? requestError.message :
          'Could not reach the assistant. Check your connection and retry.');
    } finally {
      clearTimeout(timer);
      if (requestSequence === sequence.current) {
        controller.current = null;
        setPending(false);
      }
    }
  }, []);

  const send = useCallback((text: string, includeRideStatus: boolean) => {
    const message = text.trim();
    if (!message || message.length > 2000 || controller.current) return;
    const id = `message-${Date.now()}-${sequence.current + 1}`;
    const history = messages.filter((item) => !item.failed && item.id !== failed?.id).slice(-8)
      .map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, {
      id, role: 'user', content: message, createdAt: new Date().toISOString(),
    }].slice(-32) as AssistantMessage[]);
    request({ message, history, includeRideStatus }, id).catch(() => undefined);
  }, [failed?.id, messages, request]);

  const clear = useCallback(() => {
    cancel();
    setMessages([]);
    setFailed(null);
    setError(null);
  }, [cancel]);

  return {
    messages, pending, error, send, clear,
    retry: () => { if (failed) request(failed.input, failed.id).catch(() => undefined); },
    canRetry: Boolean(failed && !pending),
  };
}
