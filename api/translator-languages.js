// Language catalog for the ride translator.
// A pair is offered only when Murf documents every stage:
// - Speech to Text (India, beta): https://murf.ai/api/docs/speech-to-text/languages
// - Text translation: https://murf.ai/api/docs/capabilities/translation
// - Falcon 2.1 speech: https://murf.ai/api/docs/voices-styles/voice-library
// Checked 2026-10-30. Translation's published list includes en-IN, hi-IN, bn-IN, and ta-IN.
// Punjabi, Gujarati, Kannada, Malayalam, Marathi, and Telugu have Murf speech, but not
// Murf translation. Dogri and Urdu are absent from all three.

export const TRANSLATOR_LANGUAGES = Object.freeze([
  { code: 'en-IN', label: 'English', stt: 'en_IN', locale: 'en-IN', voiceId: 'Anisha', translate: 'en-IN' },
  { code: 'hi-IN', label: 'Hindi', stt: 'hi', locale: 'hi-IN', voiceId: 'Anisha', translate: 'hi-IN' },
  { code: 'bn-IN', label: 'Bengali', stt: 'bn', locale: 'bn-IN', voiceId: 'Anisha', translate: 'bn-IN' },
  { code: 'ta-IN', label: 'Tamil', stt: 'ta', locale: 'ta-IN', voiceId: 'Anisha', translate: 'ta-IN' },
]);

export const UNSUPPORTED_EVALUATED_LANGUAGES = Object.freeze([
  { code: 'pa', label: 'Punjabi', reason: 'Murf translation does not list Punjabi.' },
  { code: 'gu', label: 'Gujarati', reason: 'Murf translation does not list Gujarati.' },
  { code: 'kn', label: 'Kannada', reason: 'Murf translation does not list Kannada.' },
  { code: 'ml', label: 'Malayalam', reason: 'Murf translation does not list Malayalam.' },
  { code: 'mr', label: 'Marathi', reason: 'Murf translation does not list Marathi.' },
  { code: 'te', label: 'Telugu', reason: 'Murf translation does not list Telugu.' },
  { code: 'doi', label: 'Dogri', reason: 'Murf speech recognition, translation, and Falcon speech do not list Dogri.' },
  { code: 'ur', label: 'Urdu', reason: 'Murf speech recognition, translation, and Falcon speech do not list Urdu.' },
]);

const BY_CODE = new Map(TRANSLATOR_LANGUAGES.map((language) => [language.code, language]));
const UNSUPPORTED_ALIASES = new Map([
  ['pa', 'pa'], ['pa-in', 'pa'], ['punjabi', 'pa'],
  ['gu', 'gu'], ['gu-in', 'gu'], ['gujarati', 'gu'],
  ['kn', 'kn'], ['kn-in', 'kn'], ['kannada', 'kn'],
  ['ml', 'ml'], ['ml-in', 'ml'], ['malayalam', 'ml'],
  ['mr', 'mr'], ['mr-in', 'mr'], ['marathi', 'mr'],
  ['te', 'te'], ['te-in', 'te'], ['telugu', 'te'],
  ['doi', 'doi'], ['doi-in', 'doi'], ['dogri', 'doi'],
  ['ur', 'ur'], ['ur-in', 'ur'], ['ur-pk', 'ur'], ['urdu', 'ur'],
]);

export function translatorLanguage(code) {
  return typeof code === 'string' ? BY_CODE.get(code) ?? null : null;
}

export function evaluatedUnsupported(code) {
  if (typeof code !== 'string') return null;
  const alias = UNSUPPORTED_ALIASES.get(code.trim().toLowerCase());
  return UNSUPPORTED_EVALUATED_LANGUAGES.find((language) => language.code === alias) ?? null;
}

export function confirmedTranslationPairs() {
  const pairs = [];
  for (const source of TRANSLATOR_LANGUAGES) {
    for (const target of TRANSLATOR_LANGUAGES) {
      if (source.code !== target.code) pairs.push({ source: source.code, target: target.code });
    }
  }
  return pairs;
}
