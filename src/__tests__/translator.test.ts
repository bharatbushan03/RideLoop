// Jest 25's node environment does not expose Node's AbortController.
class TestAbortSignal {
  aborted = false;
  private listeners = new Set<() => void>();
  addEventListener(_type: string, listener: () => void) { this.listeners.add(listener); }
  removeEventListener(_type: string, listener: () => void) { this.listeners.delete(listener); }
  abort() {
    this.aborted = true;
    for (const listener of this.listeners) listener();
  }
}
class TestAbortController {
  signal = new TestAbortSignal();
  abort() { this.signal.abort(); }
}
(global as { AbortController?: unknown }).AbortController ??= TestAbortController;

jest.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }
  return { ApiError, apiJson: jest.fn() };
});

jest.mock('@/lib/supabase', () => ({
  supabase: {
    channel: jest.fn(),
    removeChannel: jest.fn(async () => undefined),
  },
}));

import { ApiError } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { TranslatorSessionController } from '@/services/translator-session';
import { connectTranslator, isTranslationMessage } from '@/services/translator';
import { TRANSLATION_LANGUAGES } from '@/constants/translation-languages';
import type { TranslatedAudio, TranslationMessage, TranslatorSession } from '@/types/translator';

function sampleTurn(overrides: Partial<TranslationMessage> = {}): TranslationMessage {
  return {
    id: 'm1', requestId: '22222222-2222-4222-8222-222222222222', speaker: 'driver',
    sourceLanguage: 'en-IN', targetLanguage: 'hi-IN', sourceText: 'hello', translatedText: 'नमस्ते',
    createdAt: '2026-10-29T12:00:00.000Z', audio: null, ...overrides,
  };
}

describe('voice translator client', () => {
  it('offers only the languages Murf translates and speaks', () => {
    const codes = TRANSLATION_LANGUAGES.map((language) => language.code);
    expect(codes).toEqual(['en-IN', 'hi-IN', 'bn-IN', 'ta-IN']);
    expect(codes.join(' ')).not.toMatch(/pa-IN|doi|urdu|\bur\b/);
  });

  it('requests the microphone only after an explicit voice start and releases it on failure', async () => {
    const audio = { available: true, permissions: 0, captures: 0, stopped: 0,
      requestPermission: async () => { audio.permissions += 1; return true; },
      capture: async () => { audio.captures += 1; return null; },
      play: async () => undefined,
      stop: () => { audio.stopped += 1; },
    };
    let ended = 0;
    const controller = new TranslatorSessionController({
      audio,
      start: async () => { throw new ApiError('Voice Translator unlocks after the driver confirms pickup and your ride begins.', 409); },
      heartbeat: async () => { throw new Error('unreachable'); },
      end: async () => { ended += 1; },
      turn: async () => sampleTurn(),
      connect: async () => () => undefined,
      onState: () => undefined,
      onMessage: () => undefined,
      onClear: () => undefined,
    });
    expect(audio.permissions).toBe(0);
    await controller.start({ requestId: 'request', driverLanguage: 'en-IN', riderLanguage: 'hi-IN' }, true, false);
    expect(audio.permissions).toBe(0);
    expect(audio.captures).toBe(0);
    expect(audio.stopped).toBeGreaterThan(0);
    expect(ended).toBe(0);
    expect(controller.state.connected).toBe(false);
  });

  it('uses text mode without capturing and stops playback without dropping the translation', async () => {
    const audio = { available: true, permissions: 0, captures: 0, stopped: 0,
      requestPermission: async () => { audio.permissions += 1; return false; },
      capture: async () => { audio.captures += 1; return 'audio'; },
      play: async () => { throw new Error('playback interrupted'); },
      stop: () => { audio.stopped += 1; },
    };
    const session: TranslatorSession = {
      id: 'session', requestId: 'request', role: 'rider', driverLanguage: 'en-IN', riderLanguage: 'hi-IN',
      topic: 'ride-translator:ride:request', expiresAt: '2026-10-29T12:10:00.000Z',
    };
    let ended = 0;
    const controller = new TranslatorSessionController({
      audio,
      start: async () => session,
      heartbeat: async () => session,
      end: async () => { ended += 1; },
      turn: async () => sampleTurn(),
      connect: async () => () => undefined,
      onState: () => undefined,
      onMessage: () => undefined,
      onClear: () => undefined,
    });
    await controller.start({ requestId: 'request', driverLanguage: 'en-IN', riderLanguage: 'hi-IN' }, false, false);
    expect(audio.permissions).toBe(0);
    expect(audio.captures).toBe(0);
    expect(controller.state.connected).toBe(true);
    await controller.play({ base64: 'AAAA', encoding: 'pcm_s16le', sampleRate: 16000 } as TranslatedAudio);
    expect(controller.state.message).toMatch(/playback failed/i);
    expect(controller.state.connected).toBe(true);
    controller.stop('Translation stopped. Microphone and audio released.');
    expect(ended).toBe(1);
    expect(audio.stopped).toBeGreaterThan(0);
    expect(controller.state.connected).toBe(false);
  });

  it('stops and releases audio when pickup eligibility fails during connect', async () => {
    const audio = { available: true, permissions: 0, stopped: 0,
      requestPermission: async () => { audio.permissions += 1; return true; },
      capture: async () => null,
      play: async () => undefined,
      stop: () => { audio.stopped += 1; },
    };
    const session: TranslatorSession = {
      id: 'session', requestId: 'request', role: 'driver', driverLanguage: 'en-IN', riderLanguage: 'hi-IN',
      topic: 'ride-translator:ride:request', expiresAt: '2026-10-29T12:10:00.000Z',
    };
    let ended = 0;
    const controller = new TranslatorSessionController({
      audio,
      start: async () => session,
      heartbeat: async () => { throw new ApiError('This ride has ended. Voice translation is no longer available.', 409); },
      end: async () => { ended += 1; },
      turn: async () => sampleTurn(),
      connect: async () => () => undefined,
      onState: () => undefined,
      onMessage: () => undefined,
      onClear: () => undefined,
    });
    await controller.start({ requestId: 'request', driverLanguage: 'en-IN', riderLanguage: 'hi-IN' }, true, true);
    expect(audio.permissions).toBe(1);
    expect(ended).toBe(1);
    expect(audio.stopped).toBeGreaterThan(0);
    expect(controller.state.connected).toBe(false);
    expect(controller.state.message).toMatch(/ended/i);
  });

  it('ignores stale translation events and malformed audio', async () => {
    expect(isTranslationMessage(sampleTurn())).toBe(true);
    expect(isTranslationMessage(sampleTurn({ audio: { base64: 'abc', encoding: 'pcm_s16le', sampleRate: 8000 } }))).toBe(false);
    expect(isTranslationMessage({ ...sampleTurn(), sourceText: 'x'.repeat(2001) })).toBe(false);
    let broadcast: ((event: { payload: unknown }) => void) | null = null;
    (supabase.channel as jest.Mock).mockImplementation(() => {
      const api = {
        on(_type: string, _filter: unknown, cb: (event: { payload: unknown }) => void) {
          broadcast = cb;
          return api;
        },
        subscribe(cb: (status: string) => void) {
          cb('SUBSCRIBED');
          return api;
        },
      };
      return api;
    });
    const received: TranslationMessage[] = [];
    const session: TranslatorSession = {
      id: 'session', requestId: sampleTurn().requestId, role: 'driver', driverLanguage: 'en-IN', riderLanguage: 'hi-IN',
      topic: `ride-translator:11111111-1111-4111-8111-111111111111:${sampleTurn().requestId}`,
      expiresAt: '2026-10-29T12:10:00.000Z',
    };
    const stop = await connectTranslator(session, (item) => received.push(item), () => undefined, new AbortController().signal);
    broadcast?.({ payload: sampleTurn({ requestId: 'other-booking' }) });
    broadcast?.({ payload: { hello: 'stale' } });
    broadcast?.({ payload: sampleTurn() });
    expect(received.map((item) => item.id)).toEqual(['m1']);
    stop();
  });
});
