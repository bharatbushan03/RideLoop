import { useState, useEffect } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { useSubmitDriverVerification } from '@/hooks/use-verification';
import { uploadDriverDocument } from '@/services/verification/storage';
import { attachVehicleVerification } from '@/services/vehicles/db';
import { VEHICLES_QUERY_KEY } from '@/hooks/use-vehicles';
import type {
  DriverVerificationItem,
  InsuranceMetadata,
  VehicleMetadata,
} from '@/types/verification';
import { driverVerificationItemLabel } from '@/utils/verification';

type DriverVerificationModalProps = {
  visible: boolean;
  item: DriverVerificationItem | null;
  onClose: () => void;
  onSuccess?: () => void;
};

export function DriverVerificationModal({
  visible,
  item,
  onClose,
  onSuccess,
}: DriverVerificationModalProps) {
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const submitVerification = useSubmitDriverVerification();
  const queryClient = useQueryClient();

  // Common state
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Document photo URLs
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const [docUrlBack, setDocUrlBack] = useState<string | null>(null);

  // Vehicle fields
  const [vehicleMake, setVehicleMake] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleYear, setVehicleYear] = useState('');
  const [vehicleColor, setVehicleColor] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [vehicleCategory, setVehicleCategory] = useState<'2_wheeler' | '4_wheeler'>('4_wheeler');

  // Insurance fields
  const [insurerName, setInsurerName] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');

  // Populate existing data when modal opens
  useEffect(() => {
    if (!item) return;

    setErrorMessage(null);
    setDocUrl(item.documentUrl ?? null);
    setDocUrlBack(item.documentUrlBack ?? null);

    const meta = item.metadata ?? {};

    if (item.type === 'vehicle') {
      const v = meta as VehicleMetadata;
      setVehicleMake(v.make ?? '');
      setVehicleModel(v.model ?? '');
      setVehicleYear(v.year ?? '');
      setVehicleColor(v.color ?? '');
      setVehiclePlate(v.plateNumber ?? '');
      setVehicleCategory(v.category ?? '4_wheeler');
    } else if (item.type === 'insurance') {
      const ins = meta as InsuranceMetadata;
      setInsurerName(ins.provider ?? '');
      setPolicyNumber(ins.policyNumber ?? '');
      setInsuranceExpiry(ins.expiryDate ?? '');
    }
  }, [item]);

  if (!item) return null;

  const handlePickImage = (side: 'front' | 'back' = 'front') => {
    Alert.alert('Upload Document', 'Choose how you want to add your document', [
      {
        text: 'Camera',
        onPress: async () => {
          try {
            const result = await launchCamera({
              mediaType: 'photo',
              quality: 0.8,
              maxWidth: 1600,
              maxHeight: 1600,
              saveToPhotos: false,
            });
            if (result.assets?.[0]?.uri) {
              await processUploadedImage(result.assets[0].uri, side);
            }
          } catch (err: any) {
            setErrorMessage(err.message ?? 'Failed to capture image');
          }
        },
      },
      {
        text: 'Photo Library',
        onPress: async () => {
          try {
            const result = await launchImageLibrary({
              mediaType: 'photo',
              quality: 0.8,
              maxWidth: 1600,
              maxHeight: 1600,
            });
            if (result.assets?.[0]?.uri) {
              await processUploadedImage(result.assets[0].uri, side);
            }
          } catch (err: any) {
            setErrorMessage(err.message ?? 'Failed to select image');
          }
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const processUploadedImage = async (uri: string, side: 'front' | 'back') => {
    if (!userId) {
      setErrorMessage('User session not found.');
      return;
    }

    try {
      setUploadingImage(true);
      setErrorMessage(null);

      const publicUrl = await uploadDriverDocument({
        userId,
        verificationType: item.type,
        uri,
        side,
      });

      if (side === 'front') {
        setDocUrl(publicUrl);
      } else {
        setDocUrlBack(publicUrl);
      }
    } catch (err: any) {
      setErrorMessage(err.message ?? 'Image upload failed. Check connection and try again.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async () => {
    setErrorMessage(null);

    // Validation per document type
    if (item.type === 'vehicle') {
      if (!vehicleMake.trim() || !vehicleModel.trim()) {
        setErrorMessage('Please enter vehicle Name and model.');
        return;
      }
      if (!vehiclePlate.trim()) {
        setErrorMessage('Please enter vehicle registration number / plate.');
        return;
      }
      if (!docUrl) {
        setErrorMessage('Please upload a photo of your Registration Certificate (RC) or Vehicle.');
        return;
      }
    } else if (item.type === 'insurance') {
      if (!policyNumber.trim()) {
        setErrorMessage('Please enter your Insurance Policy Number.');
        return;
      }
      if (!insurerName.trim()) {
        setErrorMessage('Please enter the insurance company name.');
        return;
      }
      if (!docUrl) {
        setErrorMessage('Please upload a copy of your Insurance document.');
        return;
      }
    }

    // Prepare metadata
    let metadata: Record<string, unknown> = {};
    if (item.type === 'vehicle') {
      metadata = {
        make: vehicleMake.trim(),
        model: vehicleModel.trim(),
        year: vehicleYear.trim(),
        color: vehicleColor.trim(),
        plateNumber: vehiclePlate.trim().toUpperCase(),
        category: vehicleCategory,
      };
    } else if (item.type === 'insurance') {
      metadata = {
        provider: insurerName.trim(),
        policyNumber: policyNumber.trim().toUpperCase(),
        expiryDate: insuranceExpiry.trim(),
      };
    }

    try {
      setSubmitting(true);
      await submitVerification.mutateAsync({
        verificationType: item.type,
        documentUrl: docUrl,
        documentUrlBack: docUrlBack,
        metadata,
        notes: `Submitted by user on ${new Date().toISOString().split('T')[0]}`,
      });
      if (item.type === 'vehicle') {
        await attachVehicleVerification({
          make: vehicleMake,
          model: vehicleModel,
          year: vehicleYear,
          color: vehicleColor,
          plate_number: vehiclePlate,
          category: vehicleCategory,
          document_url: docUrl,
          document_url_back: docUrlBack,
        });
        void queryClient.invalidateQueries({ queryKey: VEHICLES_QUERY_KEY });
      }

      onSuccess?.();
      onClose();
      Alert.alert(
        'Submission Received',
        'Your verification documents have been submitted for admin review. You will receive an update once approved.',
      );
    } catch (err: any) {
      setErrorMessage(err.message ?? 'Submission failed. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>{driverVerificationItemLabel(item.type)}</Text>
            <Pressable
              onPress={onClose}
              style={styles.closeButton}
              accessibilityLabel="Close modal"
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scrollContent}>
            {/* Context Note */}
            <Text style={styles.guideline}>
              {item.type === 'vehicle' &&
                'Enter your vehicle details and upload the Registration Certificate (RC) for safety validation.'}
              {item.type === 'insurance' &&
                'Provide valid active motor vehicle third-party or comprehensive insurance.'}
            </Text>

            {/* FORM PER ITEM TYPE */}

            {/* VEHICLE DETAILS */}
            {item.type === 'vehicle' && (
              <View style={styles.formGroup}>
                <Input
                  label="Vehicle Name"
                  placeholder="e.g. Maruti Suzuki, Hyundai, Honda"
                  value={vehicleMake}
                  onChangeText={setVehicleMake}
                />
                <Input
                  label="Vehicle Model"
                  placeholder="e.g. Swift Dzire, i20, City"
                  value={vehicleModel}
                  onChangeText={setVehicleModel}
                />
                <View style={styles.splitRow}>
                  <View style={styles.splitHalf}>
                    <Input
                      label="Color"
                      placeholder="e.g. White"
                      value={vehicleColor}
                      onChangeText={setVehicleColor}
                    />
                  </View>
                  <View style={styles.splitHalf}>
                    <Input
                      label="Year"
                      placeholder="e.g. 2022"
                      value={vehicleYear}
                      onChangeText={setVehicleYear}
                      keyboardType="number-pad"
                      maxLength={4}
                    />
                  </View>
                </View>
                <Input
                  label="Registration Number (Plate)"
                  placeholder="e.g. MH 02 AB 1234"
                  value={vehiclePlate}
                  onChangeText={setVehiclePlate}
                  autoCapitalize="characters"
                />
                <Text style={styles.fieldLabel}>Vehicle Category</Text>
                <View style={styles.categoryRow}>
                  {(['2_wheeler', '4_wheeler'] as const).map((value) => (
                    <Pressable
                      key={value}
                      onPress={() => setVehicleCategory(value)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: vehicleCategory === value }}
                      style={[
                        styles.categoryOption,
                        vehicleCategory === value && styles.categorySelected,
                      ]}
                    >
                      <Text style={styles.categoryText}>
                        {value === '2_wheeler' ? '2 Wheeler' : '4 Wheeler'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.fieldLabel}>
                  Registration Certificate (RC) / Vehicle Photo *
                </Text>
                {docUrl ? (
                  <View style={styles.imagePreviewBox}>
                    <Image source={{ uri: docUrl }} style={styles.imagePreview} />
                    <View style={styles.imageActions}>
                      <Button
                        label="Change"
                        variant="secondary"
                        size="sm"
                        loading={uploadingImage}
                        onPress={() => handlePickImage('front')}
                      />
                      <Button
                        label="Remove"
                        variant="ghost"
                        size="sm"
                        onPress={() => setDocUrl(null)}
                      />
                    </View>
                  </View>
                ) : (
                  <Pressable
                    style={styles.uploadBox}
                    onPress={() => handlePickImage('front')}
                    disabled={uploadingImage}
                  >
                    <Text style={styles.uploadIcon}>🚗</Text>
                    <Text style={styles.uploadTitle}>
                      {uploadingImage
                        ? 'Uploading document…'
                        : 'Upload Registration Certificate (RC)'}
                    </Text>
                    <Text style={styles.uploadSub}>Clear photo of RC card or vehicle</Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* INSURANCE */}
            {item.type === 'insurance' && (
              <View style={styles.formGroup}>
                <Input
                  label="Insurance Company / Insurer"
                  placeholder="e.g. HDFC ERGO, ICICI Lombard, Bajaj Allianz"
                  value={insurerName}
                  onChangeText={setInsurerName}
                />
                <Input
                  label="Policy Number"
                  placeholder="e.g. POL-890123456"
                  value={policyNumber}
                  onChangeText={setPolicyNumber}
                  autoCapitalize="characters"
                />
                <Input
                  label="Policy Valid Till / Expiry Date"
                  placeholder="YYYY-MM-DD"
                  value={insuranceExpiry}
                  onChangeText={setInsuranceExpiry}
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                />

                <Text style={styles.fieldLabel}>Insurance Certificate / Policy Document *</Text>
                {docUrl ? (
                  <View style={styles.imagePreviewBox}>
                    <Image source={{ uri: docUrl }} style={styles.imagePreview} />
                    <View style={styles.imageActions}>
                      <Button
                        label="Change"
                        variant="secondary"
                        size="sm"
                        loading={uploadingImage}
                        onPress={() => handlePickImage('front')}
                      />
                      <Button
                        label="Remove"
                        variant="ghost"
                        size="sm"
                        onPress={() => setDocUrl(null)}
                      />
                    </View>
                  </View>
                ) : (
                  <Pressable
                    style={styles.uploadBox}
                    onPress={() => handlePickImage('front')}
                    disabled={uploadingImage}
                  >
                    <Text style={styles.uploadIcon}>📄</Text>
                    <Text style={styles.uploadTitle}>
                      {uploadingImage ? 'Uploading document…' : 'Upload Insurance Policy Copy'}
                    </Text>
                    <Text style={styles.uploadSub}>Valid active policy document photo</Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* Error Message */}
            {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

            {/* Action Buttons */}
            <View style={styles.footerActions}>
              <Button
                label="Cancel"
                variant="ghost"
                onPress={onClose}
                disabled={submitting || uploadingImage}
                style={styles.cancelBtn}
              />
              <Button
                label={submitting ? 'Submitting…' : 'Submit for Admin Review'}
                variant="primary"
                loading={submitting || uploadingImage}
                disabled={submitting || uploadingImage}
                onPress={handleSubmit}
                style={styles.submitBtn}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 35, 30, 0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface.backgroundElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '90%',
    paddingBottom: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  title: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.xl,
    color: colors.text.primary,
  },
  closeButton: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 20,
    color: colors.text.tertiary,
  },
  scrollArea: {
    paddingHorizontal: spacing.lg,
  },
  scrollContent: {
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  guideline: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  formGroup: {
    gap: spacing.sm,
  },
  splitRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  splitHalf: {
    flex: 1,
  },
  fieldLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    marginTop: spacing.xs,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  categoryOption: {
    borderColor: colors.surface.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flex: 1,
    padding: spacing.md,
  },
  categorySelected: {
    backgroundColor: colors.brand.primarySoft,
    borderColor: colors.brand.primary,
  },
  categoryText: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.sansMedium,
    textAlign: 'center',
  },
  uploadBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.brand.primaryMuted,
    backgroundColor: colors.surface.background,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  uploadIcon: {
    fontSize: 32,
  },
  uploadTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
    textAlign: 'center',
  },
  uploadSub: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    textAlign: 'center',
  },
  imagePreviewBox: {
    backgroundColor: colors.surface.background,
    borderRadius: radius.lg,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
    gap: spacing.sm,
  },
  imagePreview: {
    width: '100%',
    height: 180,
    borderRadius: radius.md,
    resizeMode: 'cover',
  },
  imageActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignSelf: 'flex-end',
  },
  declarationSection: {
    marginTop: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface.background,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.sm,
  },
  declarationTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    marginBottom: spacing.xxs,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkboxLabel: {
    flex: 1,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  errorText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  footerActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelBtn: {
    flex: 1,
  },
  submitBtn: {
    flex: 2,
  },
});
