import { AiError, parseProviderJson, providerRequest } from './ai-common.js';
import { translatorLanguage } from './translator-languages.js';

// Murf speech and text translation. Speech docs checked 2026-10-29.
// Translation docs checked 2026-10-30: POST /v1/text/translate.
// Speech to text is a beta WebSocket in the India region. A turn ends only when
// the client sends Finalize; there is no batch URL and no automatic end-of-speech.
// https://murf.ai/api/docs/speech-to-text/streaming
// https://murf.ai/api/docs/speech-to-text/audio-formats
// Speech generation for a finished phrase uses Falcon 2.1 HTTP streaming.
// PCM is headerless little-endian 16-bit audio. 16000 Hz is a documented rate.
// https://murf.ai/api/docs/text-to-speech/streaming
// https://murf.ai/api/docs/api-reference/text-to-speech/stream
// Auth: api-key header for HTTP. Speech to text also accepts api_key on the
// WebSocket URL. Node's WebSocket client cannot set handshake headers, so the
// server uses the documented query parameter and never logs or returns that URL.
const STT_URL = 'wss://in.api.murf.ai/v1/transcription/stream-input';
const TTS_URL = 'https://global.api.murf.ai/v1/speech/stream';
const TRANSLATE_URL = 'https://api.murf.ai/v1/text/translate';
const CHUNK_BYTES = 3200;

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new AiError('TRANSLATOR_SESSION_ENDED', 'Translation stopped. Reopen the translator to try again.', 410));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}

async function messageText(data) {
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('utf8');
  if (data && typeof data.text === 'function') return data.text();
  return '';
}

export function createMurfSpeech({
  env = process.env, fetchImpl = fetch, webSocketImpl = globalThis.WebSocket, paceMs = 100,
} = {}) {
  function apiKey() {
    const key = env.MURF_API_KEY?.trim();
    if (!key) {
      throw new AiError('MURF_CONFIGURATION_REQUIRED', 'Murf speech services are not configured yet. Contact your administrator.');
    }
    return key;
  }

  function requireConfigured() {
    apiKey();
    if (typeof webSocketImpl !== 'function') {
      throw new AiError('MURF_CONFIGURATION_REQUIRED', 'This server cannot open Murf speech recognition. Contact your administrator.');
    }
  }

  async function transcribe(wav, language, signal) {
    requireConfigured();
    const key = apiKey();
    const entry = translatorLanguage(language);
    if (!entry) throw new AiError('UNSUPPORTED_LANGUAGE', 'This speech language is not supported.', 422);
    const pcm = wav.subarray(44);
    if (pcm.length < 3200 || pcm.length % 2 !== 0) {
      throw new AiError('INVALID_AUDIO', 'Use a short microphone recording of at most six seconds.', 400);
    }
    const url = new URL(STT_URL);
    url.searchParams.set('language', entry.stt);
    url.searchParams.set('api_key', key);
    let socket;
    try {
      socket = new webSocketImpl(url.href);
    } catch {
      throw new AiError('PROVIDER_CONNECTION', 'Speech recognition could not be started. Please try again.', 503);
    }
    if ('binaryType' in socket) socket.binaryType = 'arraybuffer';
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      callback(value);
    };
    try {
      const transcript = await new Promise((resolve, reject) => {
        const fail = (error) => {
          try { socket.close(); } catch { /* already closed */ }
          finish(reject, error instanceof AiError ? error : new AiError(
            'PROVIDER_CONNECTION', 'Speech recognition was interrupted. Please try again.', 503,
          ));
        };
        const timer = setTimeout(() => fail(new AiError(
          'PROVIDER_TIMEOUT', 'Speech recognition took too long. Please try again.', 504,
        )), 20_000);
        const onAbort = () => fail(new AiError(
          'TRANSLATOR_SESSION_ENDED', 'Translation stopped. Reopen the translator to try again.', 410,
        ));
        if (signal?.aborted) onAbort();
        else signal?.addEventListener('abort', onAbort, { once: true });
        socket.addEventListener('error', () => fail(new AiError(
          'PROVIDER_CONNECTION', 'Speech recognition was interrupted. Please try again.', 503,
        )));
        socket.addEventListener('close', (event) => {
          if (settled) return;
          const code = event?.code;
          if (code === 4001) {
            fail(new AiError('PROVIDER_AUTH', 'Speech recognition needs administrator configuration.', 503));
          } else if (code === 4004 || code === 4005) {
            fail(new AiError('PROVIDER_RATE_LIMIT', 'Speech recognition is busy. Please try again in a minute.', 429));
          } else {
            fail(new AiError('PROVIDER_CONNECTION', 'Speech recognition was interrupted. Please try again.', 503));
          }
        });
        socket.addEventListener('message', (event) => {
          messageText(event.data).then((raw) => {
            let message;
            try { message = JSON.parse(raw); } catch { return; }
            if (message?.type === 'Error') {
              fail(new AiError('NO_SPEECH_RESULT', 'No clear speech was recognized. Try a short phrase again.', 422));
            } else if (message?.type === 'final') {
              clearTimeout(timer);
              finish(resolve, typeof message.transcript === 'string' ? message.transcript.trim() : '');
            }
          }).catch(() => fail(new AiError(
            'PROVIDER_CONNECTION', 'Speech recognition was interrupted. Please try again.', 503,
          )));
        });
        socket.addEventListener('open', () => {
          (async () => {
            if (socket.readyState !== 1) return;
            socket.send(JSON.stringify({
              type: 'AudioConfig', codec: 'pcm_s16le', sample_rate: 16000, channels: 1,
            }));
            for (let offset = 0; offset < pcm.length && !settled && socket.readyState === 1; offset += CHUNK_BYTES) {
              if (signal?.aborted) throw new AiError(
                'TRANSLATOR_SESSION_ENDED', 'Translation stopped. Reopen the translator to try again.', 410,
              );
              const slice = pcm.subarray(offset, Math.min(offset + CHUNK_BYTES, pcm.length));
              socket.send(Uint8Array.from(slice));
              if (paceMs > 0) await delay(paceMs, signal);
            }
            if (!settled) socket.send(JSON.stringify({ type: 'Finalize' }));
          })().catch(fail);
        });
      });
      try { socket.send(JSON.stringify({ type: 'CloseStream' })); } catch { /* closing */ }
      try { socket.close(); } catch { /* closing */ }
      if (!transcript || transcript.length > 2000) {
        throw new AiError('NO_SPEECH_RESULT', 'No clear speech was recognized. Try a short phrase again.', 422);
      }
      return transcript;
    } catch (error) {
      try { socket.close(); } catch { /* closing */ }
      if (error instanceof AiError && !error.message.includes(key) && !error.message.includes('api_key')) throw error;
      throw new AiError('PROVIDER_CONNECTION', 'Speech recognition was interrupted. Please try again.', 503);
    } finally {
      pcm.fill(0);
    }
  }

  async function synthesize(text, language, signal) {
    requireConfigured();
    const entry = translatorLanguage(language);
    if (!entry) throw new AiError('UNSUPPORTED_LANGUAGE', 'This speech language is not supported.', 422);
    const audio = await providerRequest(TTS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': apiKey() },
      body: JSON.stringify({
        text,
        voiceId: entry.voiceId,
        model: 'falcon-2.1',
        locale: entry.locale,
        format: 'PCM',
        sampleRate: 16000,
        channelType: 'MONO',
      }),
    }, { fetchImpl, timeoutMs: 12_000, maxBytes: 256_000, signal });
    try {
      if (!audio.length || audio.length % 2 !== 0 || audio.subarray(0, 4).toString('ascii') === 'RIFF') {
        throw new AiError('INVALID_AUDIO', 'Speech playback is unavailable for this turn.', 502);
      }
      return { base64: audio.toString('base64'), encoding: 'pcm_s16le', sampleRate: 16000 };
    } finally {
      audio.fill(0);
    }
  }

  async function translate({ text, sourceLanguage, targetLanguage, signal }) {
    requireConfigured();
    const source = translatorLanguage(sourceLanguage);
    const target = translatorLanguage(targetLanguage);
    if (!source || !target || source.code === target.code) {
      throw new AiError('UNSUPPORTED_LANGUAGE_PAIR', 'This language pair is not supported.', 422);
    }
    // Documented body is targetLanguage plus texts. Source language is detected by Murf.
    // https://murf.ai/api/docs/api-reference/translation/translate
    const payload = parseProviderJson(await providerRequest(TRANSLATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': apiKey() },
      body: JSON.stringify({ targetLanguage: target.translate, texts: [text] }),
    }, { fetchImpl, timeoutMs: 12_000, maxBytes: 32_000, signal }));
    const translated = payload?.translations?.[0]?.translated_text;
    if (typeof translated !== 'string' || !translated.trim() || translated.length > 2000) {
      throw new AiError('INVALID_TRANSLATION', 'That phrase could not be translated. Please try again.', 502);
    }
    return translated.trim();
  }

  return { requireConfigured, transcribe, synthesize, translate, sttUrl: STT_URL, ttsUrl: TTS_URL, translateUrl: TRANSLATE_URL };
}
