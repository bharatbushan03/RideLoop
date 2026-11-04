import { StyleSheet, Text, View } from 'react-native';

import { BrandHeader } from '@/components/layout/BrandHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PILOT_COPY } from '@/constants/app';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAppStore } from '@/stores/app-store';

type WelcomePanelProps = {
  onContinue: () => void;
};

export function WelcomePanel({ onContinue }: WelcomePanelProps) {
  const setHasSeenWelcome = useAppStore((state) => state.setHasSeenWelcome);
  const setPreferredRole = useAppStore((state) => state.setPreferredRole);

  return (
    <View style={styles.container}>
      <BrandHeader subtitle={PILOT_COPY.welcomeBody} />

      <View style={styles.heroBand}>
        <Text style={styles.heroLabel}>A → B</Text>
        <Text style={styles.heroTitle}>{PILOT_COPY.welcomeTitle}</Text>
      </View>

      <Card
        title="How this pilot works"
        subtitle="Drivers post seats on trips they already make. Riders request a seat along that route. Matching, payments, and chat come later."
      />

      <View style={styles.actions}>
        <Button
          label="I'm usually a driver"
          fullWidth
          onPress={() => {
            setPreferredRole('driver');
            setHasSeenWelcome(true);
            onContinue();
          }}
        />
        <Button
          label="I'm usually a rider"
          variant="secondary"
          fullWidth
          onPress={() => {
            setPreferredRole('rider');
            setHasSeenWelcome(true);
            onContinue();
          }}
        />
        <Button
          label="Explore the app shell"
          variant="ghost"
          fullWidth
          onPress={() => {
            setPreferredRole('undecided');
            setHasSeenWelcome(true);
            onContinue();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing['2xl'],
  },
  heroBand: {
    backgroundColor: colors.brand.primary,
    borderRadius: 24,
    padding: spacing['2xl'],
    gap: spacing.sm,
    overflow: 'hidden',
  },
  heroLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.accentSoft,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.inverse,
    letterSpacing: typography.letterSpacing.tight,
    lineHeight: typography.size['2xl'] * typography.lineHeight.snug,
  },
  actions: {
    gap: spacing.md,
    marginTop: 'auto',
  },
});
