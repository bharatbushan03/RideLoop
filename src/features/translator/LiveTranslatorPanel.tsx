import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, AppState, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet,
  Switch, Text, View, type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { translationLanguageLabel } from '@/constants/translation-languages';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { connectTranslator, endTranslatorSession, sendTranslationTurn, startTranslatorSession, translatorHeartbeat } from '@/services/translator';
import { translatorAudio } from '@/services/translator-audio';
import { TranslatorSessionController, type TranslatorState } from '@/services/translator-session';
import type { TranslationMessage, TranslatorCapabilities, TranslatorParticipant } from '@/types/translator';

type Props = {
  rideId: string;
  participant: TranslatorParticipant;
  capabilities: TranslatorCapabilities;
  eligible: boolean;
  onClose(): void;
  onRetry(): void;
};

export function LiveTranslatorPanel({ rideId, participant, capabilities, eligible, onClose, onRetry }: Props) {
  const { profile } = useAuth();
  const nativeLanguage = profile?.native_language ?? '';
  const nativeLabel = translationLanguageLabel(nativeLanguage);
  const [driverLanguage, setDriverLanguage] = useState(
    participant.driverLanguage ?? (participant.role === 'driver' ? nativeLanguage : ''),
  );
  const [riderLanguage, setRiderLanguage] = useState(
    participant.riderLanguage ?? (participant.role === 'rider' ? nativeLanguage : ''),
  );
  const [messages, setMessages] = useState<TranslationMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [withAudio, setWithAudio] = useState(false);
  const [state, setState] = useState<TranslatorState>({ phase: 'idle', permission: 'not_requested', message: 'Start to verify pickup and connect.', connected: false });
  const transcript = useRef<ScrollViewInstance>(null);
  const controller = useMemo(() => new TranslatorSessionController({
    audio: translatorAudio,
    start: (input, signal) => startTranslatorSession(rideId, input, signal),
    heartbeat: (id, signal) => translatorHeartbeat(rideId, id, signal),
    end: (id) => endTranslatorSession(rideId, id),
    turn: (id, input, signal) => sendTranslationTurn(rideId, id, input, signal),
    connect: connectTranslator,
    onState: setState,
    onClear: () => { setMessages([]); setDraft(''); },
    onMessage: (message) => setMessages((current) => current.some((item) => item.id === message.id)
      ? current : [...current, message].slice(-40)),
  }), [rideId]);

  useEffect(() => {
    if (!eligible) controller.stop('This ride is no longer eligible or its connection was lost. Translation stopped.');
  }, [controller, eligible]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') controller.stop('App left the foreground. Translation stopped to release your microphone.');
    });
    return () => { subscription.remove(); controller.stop(); };
  }, [controller]);
  useEffect(() => {
    if (!state.connected && state.phase !== 'connecting') {
      if (participant.driverLanguage) setDriverLanguage(participant.driverLanguage);
      else if (participant.role === 'driver' && nativeLanguage) setDriverLanguage(nativeLanguage);
      if (participant.riderLanguage) setRiderLanguage(participant.riderLanguage);
      else if (participant.role === 'rider' && nativeLanguage) setRiderLanguage(nativeLanguage);
    }
  }, [nativeLanguage, participant.driverLanguage, participant.riderLanguage, participant.role, state.connected, state.phase]);

  const active = state.connected || state.phase === 'connecting';
  const driverChoices = capabilities.languages.filter((language) => capabilities.pairs.some((pair) => pair.source === language.code));
  const riderChoices = capabilities.languages.filter((language) => capabilities.pairs.some((pair) => pair.source === driverLanguage && pair.target === language.code));
  const validPair = capabilities.pairs.some((pair) => pair.source === driverLanguage && pair.target === riderLanguage) &&
    capabilities.pairs.some((pair) => pair.source === riderLanguage && pair.target === driverLanguage);
  const roomLanguages = Boolean(participant.driverLanguage && participant.riderLanguage);
  const canStart = eligible && capabilities.ready && validPair && !active && (Boolean(nativeLanguage) || roomLanguages);
  const start = (microphone: boolean) => controller.start({ requestId: participant.requestId, driverLanguage, riderLanguage }, microphone, withAudio);
  const exit = () => { controller.stop(); onClose(); };
  const clear = () => Alert.alert('Clear this session?', 'Stop translation and clear the transcript on this device?', [
    { text: 'Keep session', style: 'cancel' },
    { text: 'Clear session', style: 'destructive', onPress: () => controller.stop('Session cleared. Start again when ready.') },
  ]);

  return (
    <SafeAreaView style={styles.safe} accessibilityViewIsModal onAccessibilityEscape={exit}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={styles.title}>Live Voice Translator</Text>
            <Text style={styles.helper}>Ride {rideId.slice(0, 8)} · You are the {participant.role}</Text>
          </View>
          <Button label="Exit" accessibilityLabel="Exit live translator" size="sm" variant="ghost" onPress={exit} />
        </View>
        <ScrollView ref={transcript} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.safety}>Configure before moving. Drivers: do not type or read while driving. Let the rider operate the conversation when possible.</Text>
          <Text style={styles.helper}>Translations may be inaccurate. This is turn-based, not a simultaneous two-way call: each phrase is recorded, transcribed, translated, then spoken. Pause between phrases. Transcripts stay on this device and RideLoop does not save the audio.</Text>
          {capabilities.liveVerified ? null : <Text style={styles.helper}>This status check does not confirm a live speech or translation response.</Text>}
          {capabilities.unsupported.length ? <Text style={styles.helper}>Not offered: {capabilities.unsupported.map((item) => item.label).join(', ')}. Murf translation does not list them.</Text> : null}
          {!capabilities.ready ? (
            <View style={styles.notice}>
              <Text accessibilityRole="alert" style={styles.body}>{capabilities.message}</Text>
              <Text style={styles.helper}>No translation languages can be offered until the Murf API key is configured.</Text>
              <Button label="Retry configuration" size="sm" variant="secondary" onPress={onRetry} />
            </View>
          ) : null}
          <View style={styles.languageSection}>
            {!nativeLanguage ? (
              <Text accessibilityRole="alert" style={styles.required}>
                Choose your native language at the bottom of Personal information on your Profile. Realtime translation stays locked until you do.
              </Text>
            ) : null}
            <Text style={styles.label}>Driver language</Text>
            {participant.role === 'driver' ? (
              <Text style={styles.body}>{nativeLabel ?? 'Not chosen on your profile'}</Text>
            ) : driverChoices.length ? <View style={styles.choices}>{driverChoices.map((language) => (
              <Button key={language.code} label={language.label} accessibilityLabel={`Driver language: ${language.label}`} accessibilityState={{ selected: driverLanguage === language.code, disabled: active }}
                size="sm" variant={driverLanguage === language.code ? 'primary' : 'secondary'} disabled={active}
                onPress={() => { setDriverLanguage(language.code); setRiderLanguage(nativeLanguage); }} />
            ))}</View> : <Text style={styles.helper}>No confirmed translation languages are available yet.</Text>}
            <Text style={styles.label}>Rider language</Text>
            {participant.role === 'rider' ? (
              <Text style={styles.body}>{nativeLabel ?? 'Not chosen on your profile'}</Text>
            ) : riderChoices.length ? <View style={styles.choices}>{riderChoices.map((language) => (
              <Button key={language.code} label={language.label} accessibilityLabel={`Rider language: ${language.label}`} accessibilityState={{ selected: riderLanguage === language.code, disabled: active }}
                size="sm" variant={riderLanguage === language.code ? 'primary' : 'secondary'} disabled={active} onPress={() => setRiderLanguage(language.code)} />
            ))}</View> : <Text style={styles.helper}>{capabilities.ready ? 'Choose a driver language to see valid rider languages.' : 'Translation pairs are not configured.'}</Text>}
          </View>
          {!translatorAudio.available ? <Text style={styles.helper}>Native microphone and playback require the Android build with the RideLoop audio module. Typed translation remains available when translation is configured.</Text> : null}
          <View style={styles.row}>
            <Switch accessibilityLabel="Include synthesized speech in translated turns" value={withAudio} onValueChange={setWithAudio} disabled={active || !capabilities.audioOutput} />
            <Text style={[styles.helper, styles.flex]}>Include spoken translations (tap Play to listen)</Text>
          </View>
          <View accessibilityLiveRegion="polite" style={styles.notice}>
            <Text style={styles.label}>{state.connected ? '● Connected' : state.phase === 'connecting' ? '○ Connecting…' : '○ Disconnected'}</Text>
            <Text style={styles.body}>{state.message}</Text>
            <Text style={styles.helper}>Microphone: {state.permission.replace('_', ' ')} · {state.phase === 'listening' ? '● Recording' : state.phase === 'processing' ? '● Processing' : 'Off'}</Text>
          </View>
          {state.permission === 'denied' ? <Button label="Open microphone settings" variant="secondary" size="sm" onPress={() => Linking.openSettings()} /> : null}
          <View style={styles.choices}>
            <Button label="Start translation" disabled={!canStart || !translatorAudio.available} loading={state.phase === 'connecting'} onPress={() => start(true)} />
            <Button label="Use text instead" variant="secondary" disabled={!canStart || !capabilities.textInput} onPress={() => start(false)} />
          </View>
          <Text accessibilityRole="header" style={styles.label}>Conversation</Text>
          {!messages.length ? <Text style={styles.helper}>Driver and rider translations will appear here after an eligible session starts.</Text> : null}
          {messages.map((message) => (
            <View key={message.id} style={styles.bubble}>
              <Text style={styles.label}>{message.speaker === 'driver' ? 'Driver' : 'Rider'} · {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
              <Text style={styles.helper}>Original · {message.sourceLanguage}</Text>
              <Text style={styles.body} selectable>{message.sourceText}</Text>
              <Text style={styles.helper}>Translation · {message.targetLanguage}</Text>
              <Text style={styles.translation} selectable>{message.translatedText}</Text>
              {message.audio ? <Button label="Play translated speech" size="sm" variant="secondary" disabled={!active || !translatorAudio.available} onPress={() => controller.play(message.audio!)} /> : null}
              {message.audioUnavailable ? <Text style={styles.helper}>Speech playback is unavailable for this phrase.</Text> : null}
            </View>
          ))}
          <Input label="Type a phrase instead of speaking" accessibilityLabel="Phrase to translate" placeholder="Type a short phrase…"
            value={draft} onChangeText={setDraft} multiline maxLength={1000} editable={state.connected} />
          <Button label="Translate text" disabled={!state.connected || !draft.trim() || state.phase === 'processing'}
            onPress={() => { const text = draft; setDraft(''); return controller.sendText(text); }} />
          <Button label="Clear session" variant="ghost" size="sm" onPress={clear} />
        </ScrollView>
        <View style={styles.footer}>
          <Button label={state.phase === 'listening' ? 'Mute microphone' : 'Unmute microphone'} variant="secondary" style={styles.flex}
            disabled={!state.connected || !translatorAudio.available || state.phase === 'processing'}
            onPress={() => state.phase === 'listening' ? controller.mute() : controller.unmute()} />
          <Button label="Stop translation" variant="danger" style={styles.flex} disabled={!active} onPress={() => controller.stop()} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface.background },
  flex: { flex: 1 },
  header: { padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.surface.border },
  title: { fontFamily: typography.fontFamily.display, fontSize: typography.size.lg, color: colors.text.primary },
  content: { padding: spacing.md, gap: spacing.md },
  body: { fontFamily: typography.fontFamily.sans, fontSize: typography.size.sm, color: colors.text.primary, lineHeight: 21 },
  helper: { fontFamily: typography.fontFamily.sans, fontSize: typography.size.xs, color: colors.text.secondary, lineHeight: 18 },
  required: { fontFamily: typography.fontFamily.sansMedium, fontSize: typography.size.sm, color: colors.state.error, lineHeight: 21 },
  label: { fontFamily: typography.fontFamily.sansSemiBold, fontSize: typography.size.sm, color: colors.brand.primary },
  safety: { fontFamily: typography.fontFamily.sansMedium, fontSize: typography.size.sm, color: colors.text.primary, backgroundColor: colors.state.warningSoft, padding: spacing.md, borderRadius: radius.md },
  notice: { backgroundColor: colors.brand.primarySoft, padding: spacing.md, borderRadius: radius.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  languageSection: { gap: spacing.sm },
  bubble: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface.card, gap: spacing.sm },
  translation: { fontFamily: typography.fontFamily.sansMedium, fontSize: typography.size.md, lineHeight: 24, color: colors.brand.accent },
  footer: { flexDirection: 'row', padding: spacing.sm, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.surface.border, backgroundColor: colors.surface.card },
});
