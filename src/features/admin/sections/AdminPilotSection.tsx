import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LoadingState } from '@/components/ui/LoadingState';
import { EmptyState } from '@/components/ui/EmptyState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useAdminGetPilotConfig,
  useAdminGetPilotMode,
  useAdminSetPilotMode,
} from '@/hooks/use-admin';

type PilotMode = 'allowlist' | 'open' | 'closed';

type AdminPilotSectionProps = {
  isAdmin: boolean;
};

const PILOT_MODE_COPY: Record<PilotMode, string> = {
  allowlist: 'Only approved pilot users (invited + approved) can use GREENCOMMUTE.',
  open: 'Any authenticated user with an active account can use GREENCOMMUTE.',
  closed: 'Access is closed — only admins can use GreenCommute.',
};

function PilotConfigItem({ feature, value }: { feature: string; value: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.featureName}>{feature}</Text>
      <Badge tone={value ? 'accent' : 'neutral'} label={value ? 'Enabled' : 'Disabled'} />
    </View>
  );
}

export function AdminPilotSection({ isAdmin }: AdminPilotSectionProps) {
  const { data: pilotModeData, isLoading: isLoadingMode } = useAdminGetPilotMode();
  const { data: configData = [], isLoading: isLoadingConfig } = useAdminGetPilotConfig();
  const { mutateAsync: setPilotMode } = useAdminSetPilotMode();

  if (isLoadingMode || isLoadingConfig) {
    return <LoadingState message="Loading pilot config…" />;
  }

  if (!pilotModeData) {
    return (
      <EmptyState title="Pilot not configured" description="Please seed pilot configuration." />
    );
  }

  const currentMode = pilotModeData as PilotMode;

  return (
    <View style={styles.container}>
      <Card>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Pilot mode</Text>
          <Badge
            tone={
              currentMode === 'open' ? 'accent' : currentMode === 'closed' ? 'neutral' : 'success'
            }
            label={currentMode}
          />
        </View>

        <Text style={styles.sectionDescription}>{PILOT_MODE_COPY[currentMode]}</Text>

        {isAdmin && (
          <View style={styles.actionRow}>
            <View style={styles.modeButtons}>
              {(['allowlist', 'open', 'closed'] as PilotMode[]).map((mode) => (
                <Button
                  key={mode}
                  label={mode}
                  variant={currentMode === mode ? 'primary' : 'ghost'}
                  size="sm"
                  onPress={() => setPilotMode({ mode })}
                  disabled={!isAdmin}
                />
              ))}
            </View>
          </View>
        )}
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Feature flags</Text>
        <Text style={styles.sectionDescription}>
          These flags gate pilot functionality. Offer-a-ride document approval is always required and
          cannot be disabled; other verification requirements default to on and optional features to off.
        </Text>

        {configData.map((item) => (
          <PilotConfigItem
            key={item.key}
            feature={
              item.key === 'REQUIRE_DRIVER_VERIFICATION'
                ? 'OFFER_RIDE_DOCUMENT_APPROVAL (always required)'
                : item.key
            }
            value={item.key === 'REQUIRE_DRIVER_VERIFICATION' ? true : item.value}
          />
        ))}
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Membership</Text>
        <Text style={styles.sectionDescription}>
          Pilot membership is managed through the Invitations and Users sections. Admins generate
          invitation codes in Invitations; accounts stay pending until approved in Users (Invited →
          Approve). Suspended users lose access immediately.
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.lg,
    color: colors.text.primary,
  },
  sectionDescription: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  featureName: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    flex: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  modeButtons: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
});
