import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import type { TranslatedAudio } from '@/types/translator';

type NativeTranslatorAudio = {
  capture(durationMs: number): Promise<string | null>;
  play(base64Pcm: string): Promise<void>;
  stop(): void;
};
const nativeAudio = NativeModules.RideLoopAudio as NativeTranslatorAudio | undefined;

export interface TranslatorAudio {
  readonly available: boolean;
  requestPermission(): Promise<boolean>;
  capture(): Promise<string | null>;
  play(audio: TranslatedAudio): Promise<void>;
  stop(): void;
}

export const translatorAudio: TranslatorAudio = {
  available: Platform.OS === 'android' && Boolean(nativeAudio),
  async requestPermission() {
    if (!this.available) return false;
    const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
    if (await PermissionsAndroid.check(permission)) return true;
    const result = await PermissionsAndroid.request(permission, {
      title: 'Microphone for this ride',
      message: 'RideLoop records short voice turns only while you run the eligible live translator. Stop or Mute ends recording.',
      buttonPositive: 'Continue', buttonNegative: 'Not now',
    });
    return result === PermissionsAndroid.RESULTS.GRANTED;
  },
  async capture() {
    if (!nativeAudio || !this.available) throw new Error('Native microphone capture is unavailable.');
    return nativeAudio.capture(4000);
  },
  async play(audio) {
    if (!nativeAudio || !this.available) throw new Error('Native audio playback is unavailable.');
    await nativeAudio.play(audio.base64);
  },
  stop() { nativeAudio?.stop(); },
};
