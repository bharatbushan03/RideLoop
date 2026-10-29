export type TranslatorLanguage = { code: string; label: string };
export type TranslatorCapabilities = {
  provider: string;
  ready: boolean;
  code: string | null;
  message: string;
  mode: 'short-turns';
  languages: TranslatorLanguage[];
  pairs: { source: string; target: string }[];
  audioInput: string;
  audioOutput: boolean;
  textInput: boolean;
  unsupported: { code: string; label: string; reason: string }[];
  liveVerified: boolean;
};
export type TranslatorParticipant = {
  requestId: string;
  role: 'driver' | 'rider';
  eligible: boolean;
  message: string;
  driverLanguage: string | null;
  riderLanguage: string | null;
};
export type TranslatorAvailability = {
  provider: TranslatorCapabilities;
  participants: TranslatorParticipant[];
};
export type TranslatorStart = {
  requestId: string;
  driverLanguage: string;
  riderLanguage: string;
};
export type TranslatorSession = TranslatorStart & {
  id: string;
  role: 'driver' | 'rider';
  topic: string;
  expiresAt: string;
};
export type TranslatedAudio = { base64: string; encoding: 'pcm_s16le'; sampleRate: 16000 };
export type TranslationMessage = {
  id: string;
  requestId: string;
  speaker: 'driver' | 'rider';
  sourceLanguage: string;
  targetLanguage: string;
  sourceText: string;
  translatedText: string;
  createdAt: string;
  audio: TranslatedAudio | null;
  audioUnavailable?: boolean;
};
export type TranslationTurn = { text?: string; audio?: string; withAudio: boolean };
