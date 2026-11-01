import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useAddEmergencyContact,
  useEmergencyContacts,
  useRemoveEmergencyContact,
  useUpdateEmergencyContact,
} from '@/hooks/use-safety';
import type { EmergencyContact } from '@/types/safety';
import { MAX_EMERGENCY_CONTACTS } from '@/types/safety';
import {
  canAddContact,
  normalizeContactName,
  normalizeContactPhone,
  normalizeRelationship,
  validateContactDraft,
} from '@/utils/safety';
import { maskContact } from '@/utils/profile';

type DraftState = {
  fullName: string;
  phone: string;
  relationship: string;
};

const EMPTY_DRAFT: DraftState = { fullName: '', phone: '', relationship: '' };

const PRIVACY_NOTE =
  'Stored only on your account — other users and pilot admins cannot see these details in the app.';

export function EmergencyContactsSection() {
  const contactsQuery = useEmergencyContacts();
  const addContact = useAddEmergencyContact();
  const updateContact = useUpdateEmergencyContact();
  const removeContact = useRemoveEmergencyContact();

  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ fullName?: string; phone?: string }>({});
  const [saving, setSaving] = useState(false);

  const contacts = contactsQuery.data ?? [];

  const resetForm = () => {
    setDraft(EMPTY_DRAFT);
    setEditingId(null);
    setErrors({});
  };

  const startEdit = (contact: EmergencyContact) => {
    setEditingId(contact.id);
    setDraft({
      fullName: contact.full_name,
      phone: contact.phone,
      relationship: contact.relationship ?? '',
    });
    setErrors({});
  };

  const handleSave = async () => {
    const normalized = {
      fullName: normalizeContactName(draft.fullName) ?? '',
      phone: normalizeContactPhone(draft.phone) ?? '',
      relationship: normalizeRelationship(draft.relationship) ?? '',
    };
    const draftErrors = validateContactDraft(normalized);
    setErrors(draftErrors);
    if (Object.keys(draftErrors).length > 0) {
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await updateContact.mutateAsync({ contactId: editingId, ...normalized });
      } else {
        await addContact.mutateAsync(normalized);
      }
      resetForm();
    } catch (err) {
      Alert.alert(
        'Could not save contact',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = (contact: EmergencyContact) => {
    Alert.alert(
      'Remove emergency contact?',
      `${contact.full_name} will no longer be listed for the SOS flow.`,
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void removeContact.mutateAsync(contact.id),
        },
      ],
    );
  };

  return (
    <Card
      title="Emergency contacts"
      subtitle={`Up to ${MAX_EMERGENCY_CONTACTS} people the SOS flow can rely on.`}
    >
      {contacts.length > 0 ? (
        <View style={styles.list}>
          {contacts.map((contact) => (
            <View key={contact.id} style={styles.contactRow}>
              <View style={styles.contactText}>
                <Text style={styles.contactName}>{contact.full_name}</Text>
                <Text style={styles.contactMeta}>
                  {maskContact(contact.phone)}
                  {contact.relationship ? ` · ${contact.relationship}` : ''}
                </Text>
              </View>
              <Button label="Edit" variant="ghost" size="sm" onPress={() => startEdit(contact)} />
              <Button
                label="Remove"
                variant="ghost"
                size="sm"
                loading={removeContact.isPending && removeContact.variables === contact.id}
                onPress={() => handleRemove(contact)}
              />
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.empty}>
          No emergency contacts yet. Add someone you trust — they are never shown to other users.
        </Text>
      )}

      {editingId || canAddContact(contacts) ? (
        <View style={styles.form}>
          <Input
            label="Full name"
            placeholder="e.g. Sam Lee"
            value={draft.fullName}
            onChangeText={(value) => setDraft((current) => ({ ...current, fullName: value }))}
            errorText={errors.fullName}
          />
          <Input
            label="Phone"
            placeholder="+1 555 000 0000"
            keyboardType="phone-pad"
            value={draft.phone}
            onChangeText={(value) => setDraft((current) => ({ ...current, phone: value }))}
            errorText={errors.phone}
            autoCapitalize="none"
          />
          <Input
            label="Relationship (optional)"
            placeholder="e.g. Spouse, roommate"
            value={draft.relationship}
            onChangeText={(value) => setDraft((current) => ({ ...current, relationship: value }))}
          />
          <View style={styles.formActions}>
            {editingId ? (
              <Button label="Cancel" variant="ghost" size="sm" onPress={resetForm} />
            ) : null}
            <Button
              label={editingId ? 'Save changes' : 'Add contact'}
              variant="secondary"
              size="sm"
              loading={saving}
              onPress={() => void handleSave()}
            />
          </View>
        </View>
      ) : null}

      <Text style={styles.note}>{PRIVACY_NOTE}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  contactText: {
    flex: 1,
    gap: 2,
  },
  contactName: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  contactMeta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  empty: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  form: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  note: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.md,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
});
