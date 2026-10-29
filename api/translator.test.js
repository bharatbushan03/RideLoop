import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { AiError } from './ai-common.js';
import { validateNativeLanguage } from './mobile.js';
import {
  createTranslatorService, loadTranslatorAccess, translatorEligible, TRANSLATOR_LOCKED_MESSAGE,
} from './translator.js';
import { confirmedTranslationPairs, TRANSLATOR_LANGUAGES } from './translator-languages.js';
import { createVoiceTranslatorProvider } from './voice-translator.js';

const RIDE = '11111111-1111-4111-8111-111111111111';
const REQUEST = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const ORG = '44444444-4444-4444-8444-444444444444';
const OTHER_ORG = '55555555-5555-4555-8555-555555555555';
const MURF_KEY = 'test-murf-key';

function member(overrides = {}) {
  return { id: USER_ID, staffRole: 'user', profile: { organization_id: ORG }, ...overrides };
}

function access(overrides = {}) {
  return {
    ride_id: RIDE, request_id: REQUEST, organization_id: ORG, participant_role: 'driver',
    ride_status: 'in_progress', request_status: 'accepted', pickup_status: 'picked_up',
    picked_up_at: '2026-10-29T12:00:00.000Z', driver_confirmed: true,
    started_at: '2026-10-29T12:00:00.000Z', completed_at: null, eligible: true,
    ...overrides,
  };
}

function wav(bytes = 3200) {
  const pcm = Buffer.alloc(bytes, 1);
  const file = Buffer.alloc(44 + pcm.length);
  file.write('RIFF', 0);
  file.writeUInt32LE(file.length - 8, 4);
  file.write('WAVE', 8);
  file.write('fmt ', 12);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(16000, 24);
  file.writeUInt32LE(32000, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(pcm.length, 40);
  pcm.copy(file, 44);
  return file;
}

function scriptedSocket(transcript) {
  const sockets = [];
  class Socket {
    constructor(url) {
      this.url = String(url);
      this.sent = [];
      this.readyState = 0;
      this.binaryType = '';
      this.listeners = new Map();
      sockets.push(this);
      queueMicrotask(() => {
        this.readyState = 1;
        this.emit('open');
      });
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) ?? [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    emit(type, event = {}) {
      for (const fn of this.listeners.get(type) ?? []) fn(event);
    }
    send(data) {
      this.sent.push(data);
      if (typeof data === 'string' && data.includes('"Finalize"')) {
        queueMicrotask(() => this.emit('message', {
          data: JSON.stringify({ type: 'final', transcript }),
        }));
      }
    }
    close() {
      this.readyState = 3;
      this.emit('close', { code: 1000 });
    }
  }
  return { Socket, sockets };
}

function responseFor(body, status = 200, headers = {}) {
  const encoded = Buffer.isBuffer(body) ? body : Buffer.from(body);
  return new Response(encoded, {
    status,
    headers: { 'content-length': String(encoded.length), ...headers },
  });
}

test('Gnani is not part of the translator and the chatbot files are unchanged by this provider', () => {
  assert.equal(existsSync(new URL('./gnani.js', import.meta.url)), false);
  const translator = readFileSync(new URL('./translator.js', import.meta.url), 'utf8');
  const mobile = readFileSync(new URL('./mobile.js', import.meta.url), 'utf8');
  assert.equal(translator.toLowerCase().includes('gnani'), false);
  assert.equal(mobile.toLowerCase().includes('gnani'), false);
  for (const name of ['chatbot.js', 'azure-openai.js']) {
    const source = readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
    assert.equal(source.includes('murf'), false);
    assert.equal(source.includes('createVoiceTranslatorProvider'), false);
    assert.equal(source.includes('AZURE_TRANSLATOR'), false);
  }
});

test('evaluated languages offer only pairs confirmed for speech and translation', () => {
  const codes = TRANSLATOR_LANGUAGES.map((language) => language.code);
  assert.deepEqual(codes, ['en-IN', 'hi-IN', 'bn-IN', 'ta-IN']);
  for (const absent of ['pa-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'te-IN', 'doi', 'ur']) {
    assert.equal(codes.includes(absent), false);
  }
  assert.equal(confirmedTranslationPairs().some((pair) => pair.source === 'en-IN' && pair.target === 'hi-IN'), true);
  assert.equal(confirmedTranslationPairs().some((pair) => pair.source === 'hi-IN' && pair.target === 'ta-IN'), true);
  assert.equal(confirmedTranslationPairs().some((pair) => pair.source === 'en-IN' && pair.target === 'pa-IN'), false);
  assert.equal(validateNativeLanguage({ nativeLanguage: 'en-IN' }).value, 'en-IN');
  assert.equal(validateNativeLanguage({ nativeLanguage: 'ta-IN' }).value, 'ta-IN');
  assert.equal(validateNativeLanguage({ nativeLanguage: 'pa-IN' }).error !== undefined, true);
  assert.equal(validateNativeLanguage({ nativeLanguage: 'doi' }).error !== undefined, true);
  assert.equal(validateNativeLanguage({ nativeLanguage: 'ur-IN' }).error !== undefined, true);
});

test('missing credentials fail closed and do not call a provider', async () => {
  const calls = [];
  const provider = createVoiceTranslatorProvider({
    env: { MURF_API_KEY: '' },
    fetchImpl: async (url) => { calls.push(String(url)); return responseFor('{}', 500); },
    webSocketImpl: class { constructor(url) { calls.push(String(url)); } },
  });
  const status = provider.capabilities();
  assert.equal(status.ready, false);
  assert.equal(status.liveVerified, false);
  assert.equal(status.languages.length, 0);
  assert.equal(status.unsupported.map((item) => item.label).join(','), 'Punjabi,Gujarati,Kannada,Malayalam,Marathi,Telugu,Dogri,Urdu');
  assert.equal(JSON.stringify(status).includes(MURF_KEY), false);
  await assert.rejects(() => provider.translateTurn({
    text: 'hello', sourceLanguage: 'en-IN', targetLanguage: 'hi-IN', signal: AbortSignal.timeout(1000), withAudio: true,
  }), (error) => error instanceof AiError && error.code === 'MURF_CONFIGURATION_REQUIRED');
  assert.deepEqual(calls, []);
});

test('languages outside Murf translation are rejected before any provider call', async () => {
  const calls = [];
  const provider = createVoiceTranslatorProvider({
    env: { MURF_API_KEY: MURF_KEY },
    fetchImpl: async (url) => { calls.push(String(url)); throw new Error('should not be called'); },
    webSocketImpl: class { constructor() { calls.push('socket'); } },
    paceMs: 0,
  });
  for (const code of ['pa-IN', 'gu-IN', 'te-IN', 'doi', 'doi-IN', 'dogri', 'ur', 'ur-IN', 'ur-PK']) {
    await assert.rejects(async () => provider.assertPair(code, 'en-IN'), (error) =>
      error instanceof AiError && error.status === 422 && /not supported/i.test(error.message) && !error.message.includes(MURF_KEY));
  }
  await assert.rejects(async () => provider.assertPair('en-IN', 'en-IN'), (error) => error.status === 422);
  assert.deepEqual(calls, []);
});

test('a spoken turn uses Murf for recognition, translation, and speech', async () => {
  const { Socket, sockets } = scriptedSocket('Where is pickup?');
  const calls = [];
  const fetchImpl = async (url, init) => {
    const href = String(url);
    calls.push({ href, init });
    assert.equal(href.toLowerCase().includes('gnani'), false);
    assert.equal(href.includes('microsofttranslator'), false);
    if (href === 'https://api.murf.ai/v1/text/translate') {
      return responseFor(JSON.stringify({ translations: [{ source_text: 'Where is pickup?', translated_text: 'पिकअप कहाँ है?' }] }));
    }
    if (href === 'https://global.api.murf.ai/v1/speech/stream') return responseFor(Buffer.from([0, 1, 2, 3]));
    throw new Error(`unexpected provider ${href.split('?')[0]}`);
  };
  const provider = createVoiceTranslatorProvider({
    env: { MURF_API_KEY: MURF_KEY },
    fetchImpl, webSocketImpl: Socket, paceMs: 0,
  });
  const result = await provider.translateTurn({
    audio: wav(), sourceLanguage: 'en-IN', targetLanguage: 'hi-IN', signal: AbortSignal.timeout(2000), withAudio: true,
  });
  assert.equal(sockets.length, 1);
  const stt = new URL(sockets[0].url);
  assert.equal(stt.origin, 'wss://in.api.murf.ai');
  assert.equal(stt.pathname, '/v1/transcription/stream-input');
  assert.equal(stt.searchParams.get('language'), 'en_IN');
  assert.equal(stt.searchParams.get('api_key'), MURF_KEY);
  assert.equal(sockets[0].sent.some((item) => typeof item === 'string' && item.includes('"AudioConfig"') && item.includes('"pcm_s16le"') && item.includes('16000')), true);
  assert.equal(sockets[0].sent.some((item) => item instanceof Uint8Array), true);
  assert.equal(sockets[0].sent.some((item) => typeof item === 'string' && item.includes('"Finalize"')), true);
  const translation = calls.find((call) => call.href.endsWith('/v1/text/translate'));
  assert.equal(translation.href, 'https://api.murf.ai/v1/text/translate');
  assert.equal(translation.init.headers['api-key'], MURF_KEY);
  assert.deepEqual(JSON.parse(translation.init.body), { targetLanguage: 'hi-IN', texts: ['Where is pickup?'] });
  const speech = calls.find((call) => call.href.endsWith('/v1/speech/stream'));
  assert.equal(speech.init.headers['api-key'], MURF_KEY);
  assert.deepEqual(JSON.parse(speech.init.body), {
    text: 'पिकअप कहाँ है?', voiceId: 'Anisha', model: 'falcon-2.1', locale: 'hi-IN',
    format: 'PCM', sampleRate: 16000, channelType: 'MONO',
  });
  assert.equal(result.sourceText, 'Where is pickup?');
  assert.equal(result.translatedText, 'पिकअप कहाँ है?');
  assert.equal(result.audio.encoding, 'pcm_s16le');
  assert.equal(result.audio.sampleRate, 16000);
  assert.equal(JSON.stringify(result).includes(MURF_KEY), false);
  const tamil = createVoiceTranslatorProvider({
    env: { MURF_API_KEY: MURF_KEY },
    fetchImpl: async (url, init) => {
      const href = String(url);
      if (href.endsWith('/v1/speech/stream')) {
        assert.equal(JSON.parse(init.body).locale, 'ta-IN');
        assert.equal(JSON.parse(init.body).voiceId, 'Anisha');
        return responseFor(Buffer.from([0, 1]));
      }
      assert.equal(href, 'https://api.murf.ai/v1/text/translate');
      assert.deepEqual(JSON.parse(init.body), { targetLanguage: 'ta-IN', texts: ['hello'] });
      return responseFor(JSON.stringify({ translations: [{ source_text: 'hello', translated_text: 'வணக்கம்' }] }));
    },
    webSocketImpl: scriptedSocket('hello').Socket,
    paceMs: 0,
  });
  const spoken = await tamil.translateTurn({
    text: 'hello', sourceLanguage: 'en-IN', targetLanguage: 'ta-IN', signal: AbortSignal.timeout(2000), withAudio: true,
  });
  assert.equal(spoken.translatedText, 'வணக்கம்');
  assert.notEqual(spoken.sourceText, spoken.translatedText);
});

test('typed text skips speech recognition and a speech failure still returns the translation', async () => {
  const sockets = [];
  const provider = createVoiceTranslatorProvider({
    env: { MURF_API_KEY: MURF_KEY },
    webSocketImpl: class { constructor() { sockets.push('opened'); } },
    paceMs: 0,
    fetchImpl: async (url, init) => {
      const href = String(url);
      if (href.endsWith('/v1/text/translate')) {
        const target = JSON.parse(init.body).targetLanguage;
        const translated = target === 'en-IN' ? 'hello there' : 'नमस्ते';
        return responseFor(JSON.stringify({ translations: [{ source_text: 'hello', translated_text: translated }] }));
      }
      return responseFor(Buffer.from('RIFF'), 200);
    },
  });
  const silent = await provider.translateTurn({
    text: 'hello', sourceLanguage: 'hi-IN', targetLanguage: 'en-IN', signal: AbortSignal.timeout(1000), withAudio: false,
  });
  assert.equal(sockets.length, 0);
  assert.equal(silent.audio, null);
  const spoken = await provider.translateTurn({
    text: 'hello', sourceLanguage: 'en-IN', targetLanguage: 'hi-IN', signal: AbortSignal.timeout(1000), withAudio: true,
  });
  assert.equal(spoken.translatedText, 'नमस्ते');
  assert.equal(spoken.audio, null);
  assert.equal(spoken.audioUnavailable, true);
});

test('provider authentication failures do not reveal credentials', async () => {
  const provider = createVoiceTranslatorProvider({
    env: { MURF_API_KEY: MURF_KEY },
    paceMs: 0,
    fetchImpl: async () => responseFor(`forbidden ${MURF_KEY}`, 403),
  });
  await assert.rejects(() => provider.translateTurn({
    text: 'hello', sourceLanguage: 'en-IN', targetLanguage: 'hi-IN', signal: AbortSignal.timeout(1000), withAudio: false,
  }), (error) => error instanceof AiError && error.code === 'PROVIDER_AUTH' && !error.message.includes(MURF_KEY));
});

test('the pickup gate fails closed for acceptance, approach, inconsistent flags, and other organizations', async () => {
  assert.equal(translatorEligible(access()), true);
  assert.equal(translatorEligible(access({
    eligible: true, ride_status: 'active', request_status: 'accepted',
    pickup_status: 'pending', driver_confirmed: false, picked_up_at: null, started_at: null,
  })), false);
  assert.equal(translatorEligible(access({
    eligible: false, ride_status: 'in_progress', pickup_status: 'pending', driver_confirmed: false, picked_up_at: null,
  })), false);
  assert.equal(translatorEligible(access({ eligible: true, picked_up_at: null })), false);
  assert.equal(translatorEligible(access({ eligible: true, ride_status: 'cancelled' })), false);
  assert.equal(translatorEligible(null), false);

  const rows = await loadTranslatorAccess({
    ...member(),
    client: { rpc: async () => ({ data: [access({ organization_id: OTHER_ORG }), access({ ride_id: '99999999-9999-4999-8999-999999999999' })], error: null }) },
  }, RIDE, REQUEST);
  assert.deepEqual(rows, []);

  let current = access({
    eligible: false, ride_status: 'active', request_status: 'accepted',
    pickup_status: 'pending', driver_confirmed: false, picked_up_at: null, started_at: null,
  });
  const turns = [];
  const service = createTranslatorService({
    provider: {
      capabilities: () => ({ ready: true, languages: [], pairs: [], unsupported: [], liveVerified: false, message: 'ok', code: null, provider: 'Murf AI', mode: 'short-turns', audioInput: 'wav', audioOutput: false, textInput: true }),
      assertPair() {},
      async translateTurn(input) { turns.push(input.text); return { sourceText: input.text, translatedText: 'x', audio: null, audioUnavailable: false }; },
    },
    loadAccess: async (user) => (user.id === USER_ID && current ? [current] : []),
    publish: async () => { throw new Error('should not publish'); },
  });
  try {
    const status = await service.status(member(), RIDE);
    assert.equal(status.participants[0].eligible, false);
    assert.equal(status.participants[0].message, TRANSLATOR_LOCKED_MESSAGE);
    await assert.rejects(() => service.start(member(), RIDE, {
      requestId: REQUEST, driverLanguage: 'en-IN', riderLanguage: 'hi-IN', eligible: true,
    }), (error) => error.code === 'TRANSLATOR_LOCKED' && error.message === TRANSLATOR_LOCKED_MESSAGE);
    await assert.rejects(() => service.start(member({ id: '33333333-3333-4333-8333-333333333334' }), RIDE, {
      requestId: REQUEST, driverLanguage: 'en-IN', riderLanguage: 'hi-IN',
    }), (error) => error.code === 'NOT_RIDE_PARTICIPANT');
    current = null;
    const isolated = createTranslatorService({
      provider: { capabilities: () => ({ ready: false, languages: [], pairs: [], unsupported: [], message: 'locked', code: null, provider: 'Murf AI', mode: 'short-turns', audioInput: 'wav', audioOutput: false, textInput: false, liveVerified: false }), assertPair() {} },
      loadAccess: async () => [],
      publish: async () => {},
    });
    try {
      await assert.rejects(() => isolated.start(member(), RIDE, {
        requestId: REQUEST, driverLanguage: 'en-IN', riderLanguage: 'hi-IN',
      }), (error) => error.code === 'NOT_RIDE_PARTICIPANT');
      await assert.rejects(() => isolated.status({ ...member(), staffRole: 'admin' }, RIDE), (error) => error.status === 401);
    } finally { isolated.close(); }
    assert.deepEqual(turns, []);
  } finally { service.close(); }
});

test('an eligible in-progress pickup can start, and cancellation or completion stops the session', async () => {
  let current = access();
  const published = [];
  const service = createTranslatorService({
    provider: {
      capabilities: () => ({ ready: true, languages: [], pairs: [], unsupported: [], liveVerified: false, message: 'ok', code: null, provider: 'Murf AI', mode: 'short-turns', audioInput: 'wav', audioOutput: false, textInput: true }),
      assertPair() {},
      async translateTurn(input) {
        return { sourceText: input.text, translatedText: 'नमस्ते', audio: null, audioUnavailable: false };
      },
    },
    loadAccess: async () => current ? [current] : [],
    publish: async (_topic, payload) => { published.push(payload); },
  });
  try {
    const started = await service.start(member(), RIDE, {
      requestId: REQUEST, driverLanguage: 'en-IN', riderLanguage: 'hi-IN',
    });
    const message = await service.turn(member(), RIDE, started.id, { text: 'hello', withAudio: false });
    assert.equal(message.sourceText, 'hello');
    assert.equal(message.translatedText, 'नमस्ते');
    assert.notEqual(message.sourceText, message.translatedText);
    assert.equal(published.length, 1);
    current = access({ eligible: false, ride_status: 'cancelled', completed_at: null });
    await assert.rejects(() => service.heartbeat(member(), RIDE, started.id), (error) =>
      error.code === 'TRANSLATOR_LOCKED' && /ended/i.test(error.message));
    await assert.rejects(() => service.turn(member(), RIDE, started.id, { text: 'again', withAudio: false }), (error) => error.status === 410);
    assert.equal(published.length, 1);
  } finally { service.close(); }
});

test('a ride that ends during translation discards the result and publishes nothing', async () => {
  let reads = 0;
  const published = [];
  const service = createTranslatorService({
    provider: {
      capabilities: () => ({ ready: true, languages: [], pairs: [], unsupported: [], liveVerified: false, message: 'ok', code: null, provider: 'Murf AI', mode: 'short-turns', audioInput: 'wav', audioOutput: false, textInput: true }),
      assertPair() {},
      async translateTurn() { return { sourceText: 'hello', translatedText: 'नमस्ते', audio: null, audioUnavailable: false }; },
    },
    loadAccess: async () => {
      reads += 1;
      return reads < 3 ? [access()] : [access({ eligible: false, ride_status: 'completed', completed_at: '2026-10-29T13:00:00.000Z' })];
    },
    publish: async (_topic, payload) => { published.push(payload); },
  });
  try {
    const started = await service.start(member(), RIDE, {
      requestId: REQUEST, driverLanguage: 'en-IN', riderLanguage: 'hi-IN',
    });
    await assert.rejects(() => service.turn(member(), RIDE, started.id, { text: 'hello', withAudio: false }), (error) =>
      error.code === 'TRANSLATOR_LOCKED');
    assert.deepEqual(published, []);
    await assert.rejects(() => service.turn(member(), RIDE, started.id, { text: 'hello', withAudio: false }), (error) => error.status === 410);
  } finally { service.close(); }
});

test('invalid audio is rejected before a provider sees it', async () => {
  const turns = [];
  const service = createTranslatorService({
    provider: {
      capabilities: () => ({ ready: true, languages: [], pairs: [], unsupported: [], liveVerified: false, message: 'ok', code: null, provider: 'Murf AI', mode: 'short-turns', audioInput: 'wav', audioOutput: false, textInput: true }),
      assertPair() {},
      async translateTurn() { turns.push('turn'); return { sourceText: 'x', translatedText: 'y', audio: null, audioUnavailable: false }; },
    },
    loadAccess: async () => [access()],
    publish: async () => {},
  });
  try {
    const started = await service.start(member(), RIDE, {
      requestId: REQUEST, driverLanguage: 'en-IN', riderLanguage: 'hi-IN',
    });
    await assert.rejects(() => service.turn(member(), RIDE, started.id, { audio: Buffer.from('not audio').toString('base64'), withAudio: false }),
      (error) => error.code === 'INVALID_AUDIO');
    assert.deepEqual(turns, []);
  } finally { service.close(); }
});
