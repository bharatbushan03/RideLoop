import { AiError } from './ai-common.js';
import { createMurfSpeech } from './murf-speech.js';
import {
  confirmedTranslationPairs, evaluatedUnsupported, TRANSLATOR_LANGUAGES, UNSUPPORTED_EVALUATED_LANGUAGES,
} from './translator-languages.js';

const READY_MESSAGE = 'Short turns only. Murf transcribes, translates, and speaks each phrase after you pause. This is not full-duplex or simultaneous translation.';

export function createVoiceTranslatorProvider({
  env = process.env,
  fetchImpl = fetch,
  webSocketImpl = globalThis.WebSocket,
  paceMs = 100,
  speech = createMurfSpeech({ env, fetchImpl, webSocketImpl, paceMs }),
} = {}) {
  function configurationError() {
    try { speech.requireConfigured(); return null; } catch (error) { return error; }
  }

  function capabilities() {
    const configuration = configurationError();
    const ready = !configuration;
    return {
      provider: 'Murf AI',
      ready,
      code: configuration?.code ?? null,
      message: ready ? READY_MESSAGE : configuration.message,
      mode: 'short-turns',
      languages: ready ? TRANSLATOR_LANGUAGES.map(({ code, label }) => ({ code, label })) : [],
      pairs: ready ? confirmedTranslationPairs() : [],
      unsupported: UNSUPPORTED_EVALUATED_LANGUAGES.map(({ code, label, reason }) => ({ code, label, reason })),
      audioInput: 'wav-pcm16-mono-16000',
      audioOutput: ready,
      textInput: ready,
      liveVerified: false,
    };
  }

  function assertPair(sourceLanguage, targetLanguage) {
    if (typeof sourceLanguage !== 'string' || typeof targetLanguage !== 'string') {
      throw new AiError('UNSUPPORTED_LANGUAGE_PAIR', 'Choose a supported language for each participant.', 422);
    }
    const blocked = evaluatedUnsupported(sourceLanguage) ?? evaluatedUnsupported(targetLanguage);
    if (blocked) {
      throw new AiError('UNSUPPORTED_LANGUAGE_PAIR', `${blocked.label} is not supported. ${blocked.reason}`, 422);
    }
    const status = capabilities();
    if (!status.ready) throw new AiError(status.code, status.message);
    if (sourceLanguage === targetLanguage ||
        !status.pairs.some((pair) => pair.source === sourceLanguage && pair.target === targetLanguage)) {
      throw new AiError('UNSUPPORTED_LANGUAGE_PAIR', 'This language pair is not supported.', 422);
    }
  }

  return {
    capabilities,
    assertPair,
    async translateTurn({ audio, text, sourceLanguage, targetLanguage, signal, withAudio = false }) {
      assertPair(sourceLanguage, targetLanguage);
      const sourceText = audio ? await speech.transcribe(audio, sourceLanguage, signal) : text;
      if (typeof sourceText !== 'string' || !sourceText.trim() || sourceText.length > 2000) {
        throw new AiError('NO_SPEECH_RESULT', 'No clear speech was recognized. Try a short phrase again.', 422);
      }
      const translatedText = await speech.translate({
        text: sourceText.trim(), sourceLanguage, targetLanguage, signal,
      });
      if (typeof translatedText !== 'string' || !translatedText.trim() || translatedText.length > 2000) {
        throw new AiError('INVALID_TRANSLATION', 'That phrase could not be translated. Please try again.', 502);
      }
      let synthesized = null;
      let audioUnavailable = false;
      if (withAudio && translatedText.length <= 240) {
        try { synthesized = await speech.synthesize(translatedText.trim(), targetLanguage, signal); }
        catch { audioUnavailable = true; }
      }
      return {
        sourceText: sourceText.trim(),
        translatedText: translatedText.trim(),
        audio: synthesized,
        audioUnavailable,
      };
    },
  };
}
