import { supabase } from '@/lib/supabase';
import type { EmergencyContactRow, Json, ReportRow } from '@/types/database';
import type { EmergencyContactDraft, RideVehicle } from '@/types/safety';

function toContactRow(row: EmergencyContactRow): EmergencyContactRow {
  return row;
}

export async function fetchEmergencyContacts(userId: string): Promise<EmergencyContactRow[]> {
  const { data, error } = await supabase
    .from('emergency_contacts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    throw error;
  }
  return (data ?? []).map(toContactRow);
}

export async function addEmergencyContact(
  userId: string,
  draft: EmergencyContactDraft,
): Promise<EmergencyContactRow> {
  const { data, error } = await supabase
    .from('emergency_contacts')
    .insert({
      user_id: userId,
      full_name: draft.fullName,
      phone: draft.phone,
      relationship: draft.relationship || null,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }
  return toContactRow(data);
}

export async function updateEmergencyContact(
  contactId: string,
  draft: EmergencyContactDraft,
): Promise<EmergencyContactRow> {
  const { data, error } = await supabase
    .from('emergency_contacts')
    .update({
      full_name: draft.fullName,
      phone: draft.phone,
      relationship: draft.relationship || null,
    })
    .eq('id', contactId)
    .select()
    .single();

  if (error) {
    throw error;
  }
  return toContactRow(data);
}

export async function removeEmergencyContact(contactId: string): Promise<void> {
  const { error } = await supabase.from('emergency_contacts').delete().eq('id', contactId);
  if (error) {
    throw error;
  }
}

export async function fetchBlocks(userId: string): Promise<{ blocked_id: string }[]> {
  const { data, error } = await supabase
    .from('blocks')
    .select('blocked_id')
    .eq('blocker_id', userId);

  if (error) {
    throw error;
  }
  return data ?? [];
}

export async function blockUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('block_user', { p_user_id: userId });
  if (error) {
    throw error;
  }
}

export async function unblockUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('unblock_user', { p_user_id: userId });
  if (error) {
    throw error;
  }
}

export interface ReportUserInput {
  userId: string;
  reason: string;
  details?: string | null;
  rideId?: string | null;
}

export async function reportUser(input: ReportUserInput): Promise<ReportRow> {
  const { data, error } = await supabase.rpc('report_user', {
    p_user_id: input.userId,
    p_reason: input.reason,
    p_details: input.details ?? null,
    p_ride_id: input.rideId ?? null,
  });

  if (error) {
    throw error;
  }
  if (!data) {
    throw new Error('Report failed to submit.');
  }
  return data;
}

export interface SosEventRecord {
  event_id: string;
  status: string;
  contacts_configured: number;
  contacts_notified: number;
}

export async function createSosEvent(rideId: string | null): Promise<SosEventRecord> {
  const { data, error } = await supabase.rpc('create_sos_event', {
    p_ride_id: rideId,
  });

  if (error) {
    throw error;
  }
  const first = data?.[0];
  if (!first) {
    throw new Error('SOS event could not be created.');
  }
  return first;
}

export async function logSafetyEvent(
  eventType: string,
  rideId: string | null,
  metadata?: Json,
): Promise<string> {
  const { data, error } = await supabase.rpc('log_safety_event', {
    p_event_type: eventType,
    p_ride_id: rideId,
    p_metadata: metadata ?? {},
  });

  if (error) {
    throw error;
  }
  if (!data) {
    throw new Error('Safety event could not be logged.');
  }
  return data;
}

export async function revealRideVehicle(rideId: string): Promise<RideVehicle | null> {
  const { data, error } = await supabase.rpc('reveal_ride_vehicle', { p_ride_id: rideId });

  if (error) {
    throw error;
  }
  const first = data?.[0];
  return first
    ? {
        vehicle_make: first.vehicle_make,
        vehicle_model: first.vehicle_model,
        vehicle_color: first.vehicle_color,
        vehicle_plate: first.vehicle_plate,
      }
    : null;
}
