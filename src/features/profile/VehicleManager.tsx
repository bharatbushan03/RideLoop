import { useCallback, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useSaveVehicle, useVehicles } from '@/hooks/use-vehicles';
import { vehicleStatusLabel, vehicleStatusTone, type UserVehicle } from '@/services/vehicles/db';
import { uploadDriverDocument } from '@/services/verification/storage';
import { rpcSubmitDriverVerification } from '@/services/verification/db';
import { useAuth } from '@/lib/auth-provider';

export function VehicleManager() {
  const { session } = useAuth();
  const { data: vehicles = [], refetch } = useVehicles();
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const saveVehicle = useSaveVehicle();
  const [editing, setEditing] = useState<UserVehicle | null>(null);
  const [open, setOpen] = useState(false);
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [plate, setPlate] = useState('');
  const [year, setYear] = useState('');
  const [color, setColor] = useState('');
  const [category, setCategory] = useState<'2_wheeler' | '4_wheeler'>('4_wheeler');
  const [documentUrl, setDocumentUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const startEditing = (vehicle?: UserVehicle) => {
    setEditing(vehicle ?? null);
    setMake(vehicle?.make ?? '');
    setModel(vehicle?.model ?? '');
    setPlate(vehicle?.plate_number ?? '');
    setYear(vehicle?.year ?? '');
    setColor(vehicle?.color ?? '');
    setCategory(vehicle?.category ?? '4_wheeler');
    setDocumentUrl(vehicle?.document_url ?? null);
    setOpen(true);
  };

  const pickRc = () => {
    Alert.alert('Upload RC', 'Choose how to upload the registration certificate.', [
      {
        text: 'Camera',
        onPress: () => void selectRc('camera'),
      },
      {
        text: 'Photo library',
        onPress: () => void selectRc('library'),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const selectRc = async (source: 'camera' | 'library') => {
    try {
      const result =
        source === 'camera'
          ? await launchCamera({ mediaType: 'photo', quality: 0.8, maxWidth: 2000, maxHeight: 2000 })
          : await launchImageLibrary({
              mediaType: 'photo',
              quality: 0.8,
              maxWidth: 2000,
              maxHeight: 2000,
            });
      const uri = result.assets?.[0]?.uri;
      if (!uri || !session?.user.id) return;
      setUploading(true);
      setDocumentUrl(
        await uploadDriverDocument({
          userId: session.user.id,
          verificationType: 'vehicle',
          uri,
        }),
      );
    } catch (error) {
      Alert.alert('Could not upload RC', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!make.trim() || !model.trim() || !plate.trim()) {
      Alert.alert('Incomplete vehicle', 'Make, model, and registration number are required.');
      return;
    }
    if (!documentUrl) {
      Alert.alert('RC required', 'Upload the vehicle registration certificate before saving.');
      return;
    }
    try {
      await saveVehicle.mutateAsync({
        id: editing?.id,
        make,
        model,
        plate_number: plate,
        year,
        color,
        category,
        document_url: documentUrl,
      });
      await rpcSubmitDriverVerification({
        verificationType: 'vehicle',
        documentUrl,
        metadata: {
          make: make.trim(),
          model: model.trim(),
          year: year.trim(),
          color: color.trim(),
          plateNumber: plate.trim().toUpperCase(),
          category,
        },
        notes: `Vehicle submitted from profile on ${new Date().toISOString().split('T')[0]}`,
      });
      setOpen(false);
    } catch (error) {
      Alert.alert('Could not save vehicle', error instanceof Error ? error.message : 'Try again.');
    }
  };

  return (
    <>
      <Card title="Manage vehicles">
        <Text style={styles.description}>
          Your registered and verified vehicles are kept here. Vehicle records cannot be deleted.
        </Text>
        {vehicles.length === 0 ? (
          <Text style={styles.empty}>No vehicles registered yet.</Text>
        ) : (
          vehicles.map((vehicle) => (
            <View key={vehicle.id} style={styles.vehicleRow}>
              <View style={styles.vehicleText}>
                <Text style={styles.vehicleName}>
                  {vehicle.make} {vehicle.model}
                </Text>
                <Text style={styles.vehicleMeta}>{vehicle.plate_number}</Text>
                <Badge
                  label={vehicleStatusLabel(vehicle.verification_status)}
                  tone={vehicleStatusTone(vehicle.verification_status)}
                />
                {vehicle.verification_status === 'rejected' ? (
                  <Text style={styles.rejectedNote}>
                    RC rejected. This vehicle cannot be used to offer a ride.
                  </Text>
                ) : null}
              </View>
              <Button label="Update" variant="ghost" size="sm" onPress={() => startEditing(vehicle)} />
            </View>
          ))
        )}
        <Button
          label="Manage vehicles"
          variant="primary"
          size="sm"
          onPress={() => startEditing()}
        />
      </Card>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editing ? 'Update vehicle' : 'Add vehicle'}</Text>
              <Pressable onPress={() => setOpen(false)} accessibilityLabel="Close vehicle editor">
                <Text style={styles.close}>✕</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.form}>
              <Input label="Make" value={make} onChangeText={setMake} />
              <Input label="Model" value={model} onChangeText={setModel} />
              <Input
                label="Registration number"
                value={plate}
                onChangeText={setPlate}
                autoCapitalize="characters"
              />
              <Input label="Year (optional)" value={year} onChangeText={setYear} />
              <Input label="Color (optional)" value={color} onChangeText={setColor} />
              <Text style={styles.categoryLabel}>Vehicle category</Text>
              <View style={styles.categoryRow}>
                {(['2_wheeler', '4_wheeler'] as const).map((value) => (
                  <Pressable
                    key={value}
                    onPress={() => setCategory(value)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: category === value }}
                    style={[styles.categoryOption, category === value && styles.categorySelected]}
                  >
                    <Text style={styles.categoryText}>
                      {value === '2_wheeler' ? '2 Wheeler' : '4 Wheeler'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.categoryLabel}>Registration certificate (RC)</Text>
              {documentUrl ? (
                <View style={styles.documentRow}>
                  <Image source={{ uri: documentUrl }} style={styles.documentPreview} />
                  <Text style={styles.documentText}>RC uploaded</Text>
                </View>
              ) : null}
              <Button
                label={documentUrl ? 'Replace RC' : 'Upload RC'}
                variant="secondary"
                loading={uploading}
                onPress={pickRc}
              />
              <Button label="Save vehicle" loading={saveVehicle.isPending || uploading} onPress={() => void save()} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  description: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
  },
  empty: { color: colors.text.tertiary, fontFamily: typography.fontFamily.sans },
  vehicleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  vehicleText: { flex: 1, gap: spacing.xs },
  vehicleName: { color: colors.text.primary, fontFamily: typography.fontFamily.sansSemiBold },
  vehicleMeta: { color: colors.text.secondary, fontFamily: typography.fontFamily.sans, fontSize: typography.size.xs },
  rejectedNote: {
    color: colors.state.error,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    marginTop: spacing.xs,
  },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)', flex: 1, justifyContent: 'flex-end' },
  modal: {
    backgroundColor: colors.surface.backgroundElevated,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '90%',
    padding: spacing.lg,
  },
  modalHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  modalTitle: { color: colors.text.primary, fontFamily: typography.fontFamily.display, fontSize: typography.size.xl },
  close: { color: colors.text.secondary, fontSize: typography.size.lg },
  form: { gap: spacing.md, paddingVertical: spacing.lg },
  categoryLabel: { color: colors.text.secondary, fontFamily: typography.fontFamily.sansMedium },
  categoryRow: { flexDirection: 'row', gap: spacing.sm },
  categoryOption: {
    borderColor: colors.surface.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flex: 1,
    padding: spacing.md,
  },
  categorySelected: { backgroundColor: colors.brand.primarySoft, borderColor: colors.brand.primary },
  categoryText: { color: colors.text.primary, fontFamily: typography.fontFamily.sansMedium, textAlign: 'center' },
  documentRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  documentPreview: { borderRadius: radius.sm, height: 56, width: 80 },
  documentText: { color: colors.text.secondary, fontFamily: typography.fontFamily.sans },
});
