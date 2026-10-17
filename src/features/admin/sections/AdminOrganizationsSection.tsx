import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { createOrganization } from '@/services/admin/db';

export function AdminOrganizationsSection() {
  const [name, setName] = useState('');
  const [hub, setHub] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!name.trim() || !hub.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError('Enter an organization name, hub name, latitude, and longitude.');
      return;
    }
    setSaving(true);
    try {
      await createOrganization({ name, hub, latitude: lat, longitude: lng });
      setName('');
      setHub('');
      setLatitude('');
      setLongitude('');
      Alert.alert('Organization created', `${name.trim()} is ready for organization members.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create organization.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <Card title="Create organization">
        <Text style={styles.hint}>
          Add the fixed transport hub users will use when offering or finding rides.
        </Text>
        <Input label="Organization name" value={name} onChangeText={setName} />
        <Input label="Hub / location name" value={hub} onChangeText={setHub} />
        <Input
          label="Latitude"
          value={latitude}
          onChangeText={setLatitude}
          keyboardType="decimal-pad"
        />
        <Input
          label="Longitude"
          value={longitude}
          onChangeText={setLongitude}
          keyboardType="decimal-pad"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Create organization" loading={saving} onPress={() => void submit()} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  hint: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
  },
  error: {
    color: colors.state.error,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
  },
});
