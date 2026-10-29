/** Languages Murf documents for speech recognition, translation, and Falcon speech. */
export const TRANSLATION_LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'bn-IN', label: 'Bengali' },
  { code: 'ta-IN', label: 'Tamil' },
] as const;

export type TranslationLanguageCode = (typeof TRANSLATION_LANGUAGES)[number]['code'];

export function translationLanguageLabel(code: string | null | undefined): string | null {
  return TRANSLATION_LANGUAGES.find((language) => language.code === code)?.label ?? null;
}
