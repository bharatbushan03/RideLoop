import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TRANSLATION_LANGUAGES } from '@/constants/translation-languages';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { saveNativeLanguage } from '@/services/auth';

export function NativeLanguageField() {
  const { profile, refreshProfile } = useAuth();
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selected = profile?.native_language ?? null;

  const choose = async (code: string) => {
    if (savingCode || code === selected) {
      return;
    }
    setError(null);
    setSavingCode(code);
    const result = await saveNativeLanguage(code);
    if (!result.ok) {
      setSavingCode(null);
      setError(result.error.message);
      return;
    }
    await refreshProfile();
    setSavingCode(null);
  };

  return (
    <View style={styles.block}>
      <Text style={styles.label}>Native language</Text>
      <Text style={styles.hint}>
        Required for realtime translation. Choose the language you speak on a ride.
      </Text>
      <View style={styles.choices}>
        {TRANSLATION_LANGUAGES.map((language) => {
          const active = selected === language.code;
          return (
            <Pressable
              key={language.code}
              accessibilityRole="radio"
              accessibilityLabel={`Native language: ${language.label}`}
              accessibilityState={{ selected: active, disabled: savingCode !== null }}
              disabled={savingCode !== null}
              onPress={() => void choose(language.code)}
              style={[styles.choice, active && styles.choiceActive]}
            >
              <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                {savingCode === language.code ? 'Saving…' : language.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!selected ? (
        <Text style={styles.required}>Choose your native language before realtime translation can start.</Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.sm,
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  label: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  hint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.relaxed,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  choice: {
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radius.full,
    backgroundColor: colors.surface.background,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  choiceActive: {
    borderColor: colors.brand.primary,
    backgroundColor: colors.brand.primarySoft,
  },
  choiceText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.primary,
  },
  choiceTextActive: {
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansSemiBold,
  },
  required: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.state.error,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.state.error,
  },
});
