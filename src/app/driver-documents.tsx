import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useDriverVerification } from '@/hooks/use-verification';
import { DriverVerificationModal } from '@/features/verification/DriverVerificationModal';
import type { RootStackParamList } from '@/navigation';
import type { DriverVerificationItem } from '@/types/verification';
import { driverVerificationItemLabel, driverVerificationStatusLabel } from '@/utils/verification';

type DriverDocumentsScreenNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'DriverDocuments'
>;

export default function DriverDocumentsScreen() {
  const navigation = useNavigation<DriverDocumentsScreenNavigationProp>();
  const { data: driver, isLoading, refetch } = useDriverVerification();

  const [activeModalItem, setActiveModalItem] = useState<DriverVerificationItem | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  if (isLoading || !driver) {
    return <LoadingState message="Loading documents…" />;
  }

  return (
    <Screen scroll>
      <View style={styles.container}>
        <Text style={styles.title}>Offer Ride Documents</Text>
        <Text style={styles.subtitle}>
          Securely manage your vehicle details, registration certificate (RC), and insurance policy
          for admin review.
        </Text>

        <View style={styles.itemsList}>
          {driver.items.map((item) => {
            const hasDoc = Boolean(item.documentUrl);

            return (
              <Card
                key={item.type}
                title={driverVerificationItemLabel(item.type)}
                subtitle={
                  hasDoc
                    ? `Status: ${driverVerificationStatusLabel(item.status)}`
                    : 'No document uploaded yet'
                }
              >
                <View style={styles.cardHeader}>
                  <Badge
                    label={driverVerificationStatusLabel(item.status)}
                    tone={
                      item.status === 'verified'
                        ? 'success'
                        : item.status === 'pending'
                          ? 'warning'
                          : item.status === 'rejected'
                            ? 'error'
                            : 'neutral'
                    }
                  />
                  {item.expiresAt ? (
                    <Text style={styles.expiryText}>
                      Valid until: {new Date(item.expiresAt).toLocaleDateString()}
                    </Text>
                  ) : null}
                </View>

                {/* Primary Document Preview */}
                {item.documentUrl ? (
                  <View style={styles.previewContainer}>
                    <Pressable
                      style={styles.imagePressable}
                      onPress={() => setPreviewImageUrl(item.documentUrl!)}
                    >
                      <Image source={{ uri: item.documentUrl }} style={styles.docImage} />
                      <Text style={styles.zoomHint}>🔍 Tap image to zoom</Text>
                    </Pressable>

                    {item.documentUrlBack ? (
                      <Pressable
                        style={styles.imagePressable}
                        onPress={() => setPreviewImageUrl(item.documentUrlBack!)}
                      >
                        <Image source={{ uri: item.documentUrlBack }} style={styles.docImage} />
                        <Text style={styles.zoomHint}>🔍 Back side</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.emptyDocBox}>
                    <Text style={styles.emptyDocText}>
                      Document not submitted. Tap below to upload and verify.
                    </Text>
                  </View>
                )}

                {item.notes ? (
                  <View style={styles.notesBox}>
                    <Text style={styles.notesTitle}>Note / Feedback:</Text>
                    <Text style={styles.notesText}>{item.notes}</Text>
                  </View>
                ) : null}

                <View style={styles.cardActions}>
                  <Button
                    label={hasDoc ? 'Update Document' : 'Upload Document'}
                    variant={hasDoc ? 'secondary' : 'primary'}
                    size="sm"
                    onPress={() => setActiveModalItem(item)}
                  />
                </View>
              </Card>
            );
          })}
        </View>

        <Button
          label="View offer ride status"
          variant="secondary"
          fullWidth
          onPress={() => navigation.navigate('DriverVerification')}
        />
      </View>

      {/* Verification Upload Modal */}
      <DriverVerificationModal
        visible={Boolean(activeModalItem)}
        item={activeModalItem}
        onClose={() => setActiveModalItem(null)}
        onSuccess={() => void refetch()}
      />

      {/* Image Preview Modal */}
      <Modal
        visible={Boolean(previewImageUrl)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewImageUrl(null)}
      >
        <View style={styles.imageModalBackdrop}>
          <Pressable style={styles.imageModalClose} onPress={() => setPreviewImageUrl(null)}>
            <Text style={styles.imageModalCloseText}>✕ Close</Text>
          </Pressable>
          {previewImageUrl ? (
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.fullImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  itemsList: {
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  expiryText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  previewContainer: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  imagePressable: {
    flex: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.background,
    alignItems: 'center',
    padding: spacing.xxs,
  },
  docImage: {
    width: '100%',
    height: 120,
    borderRadius: radius.sm,
    resizeMode: 'cover',
  },
  zoomHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 10,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
  emptyDocBox: {
    backgroundColor: colors.surface.background,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    marginTop: spacing.sm,
    alignItems: 'center',
  },
  emptyDocText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    textAlign: 'center',
  },
  notesBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: 'rgba(0,0,0,0.02)',
    borderRadius: radius.sm,
  },
  notesTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  notesText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.primary,
    marginTop: spacing.xxs,
  },
  cardActions: {
    marginTop: spacing.md,
    alignSelf: 'flex-end',
  },
  imageModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  imageModalClose: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    zIndex: 10,
  },
  imageModalCloseText: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
  },
  fullImage: {
    width: '100%',
    height: '80%',
  },
});
