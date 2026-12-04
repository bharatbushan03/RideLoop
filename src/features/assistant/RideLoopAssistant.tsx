import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
  type TextInputInstance,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocationManager } from '@maplibre/maplibre-react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { elevation, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { AssistantRideCards } from '@/features/assistant/AssistantRideCards';
import { deviceLocation, resolvedPlace } from '@/features/assistant/assistant-request';
import { useAssistant } from '@/hooks/use-assistant';
import { mapsService } from '@/services/maps';

const SUGGESTIONS = [
  'How do I find a ride?',
  'How can I offer a ride?',
  'How do I join a ride?',
  'How does ride matching work?',
  'What should I do if a driver cancels?',
  'How do I report a safety concern?',
  'How do I use the voice translator?',
  "What are RideLoop's safety guidelines?",
];

export function RideLoopAssistant({
  visible,
  tabBarHeight,
}: {
  visible: boolean;
  tabBarHeight: number;
}) {
  const [open, setOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [draft, setDraft] = useState('');
  const [placeDraft, setPlaceDraft] = useState('');
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [includeRideStatus, setIncludeRideStatus] = useState(false);
  const chat = useAssistant();
  const composer = useRef<TextInputInstance>(null);
  const conversation = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = width >= 768;

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useEffect(() => {
    if (!visible) setOpen(false);
  }, [visible]);

  const close = () => {
    Keyboard.dismiss();
    setOpen(false);
  };
  const send = (text = draft, extras?: Parameters<typeof chat.send>[2]) => {
    if (!text.trim() || chat.pending) return;
    chat.send(text, includeRideStatus, extras);
    setDraft('');
  };
  const latestAssistant = [...chat.messages]
    .reverse()
    .find((message) => message.role === 'assistant');
  const locationRequest = latestAssistant?.locationRequest ?? null;
  const submitPlace = async () => {
    const field = locationRequest?.field ?? 'pickup';
    const label = placeDraft.trim();
    if (!label || chat.pending) return;
    setPlaceError(null);
    let coords: { latitude: number; longitude: number } | null = null;
    try {
      coords = await mapsService.geocode(label);
    } catch {
      coords = null;
    }
    const place = resolvedPlace(field, label, coords);
    send(
      field === 'pickup' ? `My pickup is ${label}` : `My destination is ${label}`,
      place ? { resolvedPlaces: [place], locationIntent: field } : { locationIntent: field },
    );
    setPlaceDraft('');
  };
  const shareCurrentLocation = async () => {
    if (chat.pending || locating) return;
    setLocating(true);
    setPlaceError(null);
    try {
      const granted = await LocationManager.requestPermissions();
      const position = granted ? await LocationManager.getCurrentPosition() : null;
      let label = 'Current location';
      if (position) {
        try {
          label = (
            await mapsService.reverseGeocode(position.coords.latitude, position.coords.longitude)
          ).label;
        } catch {
          label = 'Current location';
        }
      }
      const location = deviceLocation(
        granted,
        position
          ? {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              label,
            }
          : null,
      );
      if (!granted) {
        setPlaceError('Location permission was denied. Enter a pickup or destination instead.');
        return;
      }
      if (!location) {
        setPlaceError('I could not read your current location. Enter a place instead.');
        return;
      }
      const field = locationRequest?.field ?? 'pickup';
      send(
        field === 'pickup'
          ? 'Use my current location as the pickup.'
          : 'Use my current location as the destination.',
        {
          location,
          locationIntent: field,
        },
      );
    } catch {
      setPlaceError('I could not read your current location. Enter a place instead.');
    } finally {
      setLocating(false);
    }
  };
  const confirmClear = () =>
    Alert.alert('Clear conversation?', 'These messages will be removed from this app session.', [
      { text: 'Keep conversation', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          chat.clear();
          setDraft('');
        },
      },
    ]);

  return (
    <>
      {visible && !keyboardVisible && !open ? (
        <Pressable
          testID="assistant-launcher"
          accessibilityRole="button"
          accessibilityLabel="Open RideLoop AI Assistant"
          accessibilityHint="Opens help about using RideLoop"
          onPress={() => setOpen(true)}
          style={[
            styles.launcher,
            { bottom: tabBarHeight + spacing.sm, right: insets.right + spacing.md },
          ]}
        >
          <Text style={styles.launcherIcon} importantForAccessibility="no">
            ✦
          </Text>
          <Text style={styles.launcherLabel} importantForAccessibility="no">
            AI
          </Text>
        </Pressable>
      ) : null}
      <Modal
        visible={open && visible}
        transparent
        animationType="fade"
        onRequestClose={close}
        onShow={() => composer.current?.focus()}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <SafeAreaView style={styles.modalSafe}>
            <View
              testID="assistant-panel"
              accessibilityViewIsModal
              onAccessibilityEscape={close}
              style={[
                styles.panel,
                compact
                  ? {
                      width: 420,
                      height: Math.min(540, height - tabBarHeight - 80),
                      alignSelf: 'flex-end',
                    }
                  : styles.mobilePanel,
              ]}
            >
              <View style={styles.header}>
                <Text accessibilityRole="header" style={styles.title}>
                  RideLoop AI Assistant
                </Text>
                <Button
                  label="Close"
                  accessibilityLabel="Close RideLoop AI Assistant"
                  variant="ghost"
                  size="sm"
                  onPress={close}
                />
              </View>
              <ScrollView
                ref={conversation}
                style={styles.conversation}
                contentContainerStyle={styles.conversationContent}
                keyboardShouldPersistTaps="handled"
                onContentSizeChange={() => conversation.current?.scrollToEnd({ animated: true })}
              >
                <Text style={styles.body}>
                  Hi! I can help you find, offer and manage rides, and explain safety features.
                </Text>
                <Text style={styles.helper}>
                  Not an emergency service. For urgent danger, contact local emergency services
                  directly.
                </Text>
                <Text style={styles.helper}>
                  Messages are kept only in this app session. Recent messages are sent to Groq to
                  answer your question.
                </Text>
                {chat.messages.length === 0 ? (
                  <View style={styles.suggestions}>
                    {SUGGESTIONS.map((question) => (
                      <Pressable
                        key={question}
                        accessibilityRole="button"
                        onPress={() => send(question)}
                        style={styles.chip}
                      >
                        <Text style={styles.chipText}>{question}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {chat.messages.map((message, index) => (
                  <View
                    key={message.id}
                    accessibilityLiveRegion={message.role === 'assistant' ? 'polite' : 'none'}
                    style={[
                      styles.bubble,
                      message.role === 'user' ? styles.userBubble : styles.assistantBubble,
                    ]}
                  >
                    <Text style={styles.speaker}>
                      {message.role === 'user' ? 'You' : 'RideLoop AI'}
                    </Text>
                    <Text selectable style={styles.body}>
                      {message.content}
                    </Text>
                    {message.role === 'assistant' && message.rides?.length ? (
                      <AssistantRideCards
                        rides={message.rides}
                        disabled={chat.pending}
                        onView={(index) => send(`View details of ride ${index}`)}
                        onRequest={(index) => send(`Request ride ${index}`)}
                      />
                    ) : null}
                    {message.role === 'assistant' &&
                    message.confirmation &&
                    index === chat.messages.length - 1 ? (
                      <View style={styles.row}>
                        <Button
                          label={
                            message.confirmation.kind === 'cancel'
                              ? 'Cancel request'
                              : message.confirmation.kind === 'date'
                                ? 'Use this date'
                                : 'Send ride request'
                          }
                          size="sm"
                          onPress={() => send('Yes')}
                          disabled={chat.pending}
                        />
                        <Button
                          label="Not now"
                          variant="secondary"
                          size="sm"
                          onPress={() => send('No, do not send it')}
                          disabled={chat.pending}
                        />
                      </View>
                    ) : null}
                    <Text style={styles.helper}>
                      {new Date(message.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {message.failed ? ' · Not answered' : ''}
                    </Text>
                  </View>
                ))}
                {chat.pending ? (
                  <View
                    style={styles.row}
                    accessibilityLiveRegion="polite"
                    accessibilityLabel="Assistant is preparing an answer"
                  >
                    <ActivityIndicator color={colors.brand.primary} />
                    <Text style={styles.helper}>{chat.activity}</Text>
                  </View>
                ) : null}
                {chat.error ? (
                  <Text
                    accessibilityRole="alert"
                    accessibilityLiveRegion="assertive"
                    style={styles.error}
                  >
                    {chat.error}
                  </Text>
                ) : null}
                {chat.canRetry ? (
                  <Button label="Retry answer" variant="secondary" size="sm" onPress={chat.retry} />
                ) : null}
              </ScrollView>
              {locationRequest ? (
                <View style={styles.placeBox}>
                  <Text style={styles.helper}>
                    {locationRequest.field === 'pickup'
                      ? 'Pickup for this search'
                      : 'Destination for this search'}
                    . Current location is used only if you choose it.
                  </Text>
                  <Input
                    accessibilityLabel={
                      locationRequest.field === 'pickup' ? 'Pickup place' : 'Destination place'
                    }
                    placeholder={
                      locationRequest.field === 'pickup' ? 'Enter a pickup' : 'Enter a destination'
                    }
                    value={placeDraft}
                    onChangeText={setPlaceDraft}
                    maxLength={120}
                  />
                  {placeError ? (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {placeError}
                    </Text>
                  ) : null}
                  <View style={[styles.row, styles.wrap]}>
                    <Button
                      label="Use this place"
                      size="sm"
                      onPress={() => {
                        submitPlace().catch(() => setPlaceError('Enter the place again.'));
                      }}
                      disabled={!placeDraft.trim() || chat.pending}
                    />
                    <Button
                      label={locating ? 'Locating…' : 'Use current location'}
                      variant="secondary"
                      size="sm"
                      onPress={() => {
                        shareCurrentLocation().catch(() =>
                          setPlaceError(
                            'I could not read your current location. Enter a place instead.',
                          ),
                        );
                      }}
                      disabled={chat.pending || locating}
                    />
                  </View>
                </View>
              ) : null}
              <View style={styles.composer}>
                <View style={styles.row}>
                  <Switch
                    value={includeRideStatus}
                    onValueChange={setIncludeRideStatus}
                    accessibilityLabel="Include my recent ride statuses"
                  />
                  <Text style={[styles.helper, styles.flex]}>Include my recent ride statuses</Text>
                  <Button
                    label="Clear"
                    variant="ghost"
                    size="sm"
                    onPress={confirmClear}
                    disabled={chat.messages.length === 0}
                  />
                </View>
                <Input
                  ref={composer}
                  testID="assistant-composer"
                  accessibilityLabel="Message RideLoop AI Assistant"
                  placeholder="Ask about RideLoop…"
                  value={draft}
                  onChangeText={setDraft}
                  maxLength={2000}
                  multiline
                  submitBehavior={compact ? 'submit' : 'newline'}
                  onSubmitEditing={() => send()}
                  style={styles.input}
                />
                <View style={styles.sendRow}>
                  <Text style={styles.helper}>
                    {draft.length}/2,000 · {compact ? 'Enter to send' : 'Return for a new line'}
                  </Text>
                  <Button
                    label="Send"
                    accessibilityLabel="Send assistant message"
                    size="sm"
                    onPress={() => send()}
                    disabled={!draft.trim() || chat.pending}
                  />
                </View>
              </View>
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  launcher: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    ...elevation.level2,
  },
  launcherIcon: { color: colors.text.inverse, fontSize: 23, lineHeight: 25 },
  launcherLabel: {
    color: colors.text.inverse,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.xs,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(26,31,35,0.35)' },
  modalSafe: { flex: 1, justifyContent: 'flex-end', padding: spacing.sm },
  panel: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    overflow: 'hidden',
    ...elevation.level3,
  },
  mobilePanel: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  title: {
    flex: 1,
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.lg,
    color: colors.text.primary,
  },
  conversation: { flex: 1 },
  conversationContent: { padding: spacing.md, gap: spacing.md },
  body: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    lineHeight: 21,
    color: colors.text.primary,
  },
  helper: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: 18,
  },
  speaker: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
  },
  suggestions: { gap: spacing.sm },
  chip: {
    padding: spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.brand.primarySoft,
  },
  chipText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  bubble: { maxWidth: '94%', padding: spacing.md, borderRadius: radius.lg, gap: spacing.xs },
  userBubble: { alignSelf: 'flex-end', backgroundColor: colors.brand.primarySoft },
  assistantBubble: { alignSelf: 'flex-start', backgroundColor: colors.surface.containerLow },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexWrap: 'wrap' },
  flex: { flex: 1 },
  error: {
    color: colors.state.error,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
  },
  placeBox: {
    padding: spacing.sm,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  composer: {
    padding: spacing.sm,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  input: {
    minHeight: 48,
    maxHeight: 110,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  sendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
