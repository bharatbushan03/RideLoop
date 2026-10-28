import { AiError, parseProviderJson, providerRequest } from './ai-common.js';

// Verified against https://docs.gnani.ai/api/STT/speech-to-text.md on 2026-10-27.
// This is a speech language catalog, NOT a list of supported translation pairs.
export const GNANI_SPEECH_LANGUAGES = Object.freeze([
  { code: 'en-IN', label: 'English' }, { code: 'hi-IN', label: 'Hindi' },
  { code: 'pa-IN', label: 'Punjabi' }, { code: 'bn-IN', label: 'Bengali' },
  { code: 'gu-IN', label: 'Gujarati' }, { code: 'kn-IN', label: 'Kannada' },
  { code: 'ml-IN', label: 'Malayalam' }, { code: 'mr-IN', label: 'Marathi' },
  { code: 'ta-IN', label: 'Tamil' }, { code: 'te-IN', label: 'Telugu' },
]);
const LANGUAGE_CODES = new Set(GNANI_SPEECH_LANGUAGES.map((language) => language.code));
const V3_VOICES = new Set(['Avinash', 'Shivani', 'Lakshmi', 'Kalpana', 'Shubham', 'Prakash',
  'Devansh', 'Yashraj', 'Chetana', 'Vasudha', 'Riyaa', 'Tarika', 'Harshad']);

/**
 * The missing Gnani translation capability has an explicit integration boundary:
 * translation = { provider: 'gnani', documentationUrl, pairs: [{source,target}],
 *                 translate: async ({text, sourceLanguage, targetLanguage, signal}) => string }
 * Only a documented, reviewed Gnani implementation may be wired in here. No
 * environment flag, language list or client input can pretend it is implemented.
 * Tests inject an in-process fake; production supplies no fake or alternate LLM.
 */
export function createGnaniProvider({ env = process.env, fetchImpl = fetch, translation = null } = {}) {
  function speechConfig() {
    const key = env.GNANI_API_KEY?.trim();
    let base;
    try { base = new URL(env.GNANI_API_URL?.trim() || 'https://api.vachana.ai'); } catch { /* unavailable */ }
    if (!key || !base || base.protocol !== 'https:' || base.username || base.password ||
        base.search || base.hash || !['', '/'].includes(base.pathname)) {
      throw new AiError('GNANI_CONFIGURATION_REQUIRED', 'Gnani voice services are not configured yet. Contact your administrator.');
    }
    return { key, base };
  }

  function capabilities() {
    let configurationError = null;
    try { speechConfig(); } catch (error) { configurationError = error; }
    const implemented = translation?.provider === 'gnani' &&
      typeof translation.translate === 'function' && /^https:\/\//.test(translation.documentationUrl ?? '');
    const documentedPairs = implemented && Array.isArray(translation.pairs) ? translation.pairs : [];
    const pairs = documentedPairs.filter((pair) =>
      LANGUAGE_CODES.has(pair.source) && LANGUAGE_CODES.has(pair.target) && pair.source !== pair.target &&
      documentedPairs.some((reverse) => reverse.source === pair.target && reverse.target === pair.source))
      .map(({ source, target }) => ({ source, target }));
    const ready = !configurationError && implemented && pairs.length > 0;
    return {
      provider: 'Gnani AI', ready,
      code: configurationError?.code ?? (ready ? null : 'GNANI_TRANSLATION_NOT_CONFIGURED'),
      message: configurationError?.message ?? (ready
        ? 'Short audio turns are processed after recording; this is not simultaneous streaming.'
        : 'Gnani speech recognition and playback are documented, but a documented language-translation service and supported pairs must be configured before translation can start.'),
      mode: 'short-turns',
      languages: ready ? GNANI_SPEECH_LANGUAGES.filter((language) => pairs.some((pair) => pair.source === language.code)) : [],
      pairs: ready ? pairs : [],
      audioInput: 'wav-pcm16-mono-16000',
      audioOutput: env.GNANI_TTS_MODEL === 'timbre-v3.0' && V3_VOICES.has(env.GNANI_TTS_VOICE),
      textInput: ready,
    };
  }

  function assertPair(sourceLanguage, targetLanguage) {
    const status = capabilities();
    if (!status.ready) throw new AiError(status.code, status.message);
    if (!status.pairs.some((pair) => pair.source === sourceLanguage && pair.target === targetLanguage)) {
      throw new AiError('UNSUPPORTED_LANGUAGE_PAIR', 'This language pair is not supported by the configured Gnani service.', 422);
    }
  }

  async function transcribe(wav, language, signal) {
    const { key, base } = speechConfig();
    if (!LANGUAGE_CODES.has(language)) throw new AiError('UNSUPPORTED_LANGUAGE', 'This speech language is not supported.', 422);
    const body = new FormData();
    body.set('audio_file', new Blob([wav], { type: 'audio/wav' }), 'turn.wav');
    body.set('language_code', language);
    body.set('format', 'verbatim');
    const result = parseProviderJson(await providerRequest(new URL('/stt/v3', base), {
      method: 'POST', headers: { 'X-API-Key-ID': key }, body,
    }, { fetchImpl, timeoutMs: 15_000, maxBytes: 32_000, signal }));
    if (result.success !== true || typeof result.transcript !== 'string' ||
        !result.transcript.trim() || result.transcript.length > 2000) {
      throw new AiError('NO_SPEECH_RESULT', 'No clear speech was recognized. Try a short phrase again.', 422);
    }
    return result.transcript.trim();
  }

  async function synthesize(text, language, signal) {
    const { key, base } = speechConfig();
    if (!capabilities().audioOutput) return null;
    if (!LANGUAGE_CODES.has(language)) throw new AiError('UNSUPPORTED_LANGUAGE', 'This speech language is not supported.', 422);
    // The documented raw PCM response is directly playable by the native adapter.
    const audio = await providerRequest(new URL('/api/v1/tts/inference', base), {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-API-Key-ID': key },
      body: JSON.stringify({
        text, language, model: env.GNANI_TTS_MODEL, voice: env.GNANI_TTS_VOICE, speed: 1,
        audio_config: { sample_rate: 16000, num_channels: 1, sample_width: 2, encoding: 'linear_pcm', container: 'raw' },
      }),
    }, { fetchImpl, timeoutMs: 12_000, maxBytes: 256_000, signal });
    if (!audio.length || audio.length % 2 !== 0) {
      throw new AiError('INVALID_AUDIO', 'Speech playback is unavailable for this turn.', 502);
    }
    try { return { base64: audio.toString('base64'), encoding: 'pcm_s16le', sampleRate: 16000 }; }
    finally { audio.fill(0); }
  }

  return {
    capabilities, assertPair, transcribe, synthesize,
    async translateTurn({ audio, text, sourceLanguage, targetLanguage, signal, withAudio = false }) {
      assertPair(sourceLanguage, targetLanguage); // Fail before recording upload reaches any paid service.
      const sourceText = audio ? await transcribe(audio, sourceLanguage, signal) : text;
      const translatedText = await translation.translate({ text: sourceText, sourceLanguage, targetLanguage, signal });
      if (typeof translatedText !== 'string' || !translatedText.trim() || translatedText.length > 2000) {
        throw new AiError('INVALID_TRANSLATION', 'Gnani could not translate that phrase. Please try again.', 502);
      }
      let synthesized = null;
      let audioUnavailable = false;
      if (withAudio && capabilities().audioOutput && translatedText.length <= 240) {
        try { synthesized = await synthesize(translatedText, targetLanguage, signal); }
        catch { audioUnavailable = true; }
      }
      return { sourceText, translatedText: translatedText.trim(), audio: synthesized, audioUnavailable };
    },
  };
}
