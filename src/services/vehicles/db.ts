import { supabase } from '@/lib/supabase';

export type VehicleVerificationStatus =
  | 'unverified'
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'expired';

export type UserVehicle = {
  id: string;
  make: string;
  model: string;
  year: string | null;
  color: string | null;
  category: '2_wheeler' | '4_wheeler';
  plate_number: string;
  verification_status: VehicleVerificationStatus;
  document_url: string | null;
  document_url_back: string | null;
  verified_at: string | null;
};

export function normalizePlate(plate: string | null | undefined): string {
  return (plate ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function vehicleStatusLabel(status: VehicleVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'pending':
      return 'Pending review';
    case 'rejected':
      return 'Rejected';
    case 'expired':
      return 'Expired';
    default:
      return 'Unverified';
  }
}

export function vehicleStatusTone(
  status: VehicleVerificationStatus,
): 'neutral' | 'success' | 'warning' | 'error' {
  switch (status) {
    case 'verified':
      return 'success';
    case 'pending':
      return 'warning';
    case 'rejected':
    case 'expired':
      return 'error';
    default:
      return 'neutral';
  }
}

export type SaveVehicleInput = {
  id?: string;
  make: string;
  model: string;
  year?: string;
  color?: string;
  category: '2_wheeler' | '4_wheeler';
  plate_number: string;
  document_url?: string | null;
  document_url_back?: string | null;
};

export async function fetchUserVehicles(): Promise<UserVehicle[]> {
  const { data, error } = await supabase
    .from('user_vehicles')
    .select(
      'id, make, model, year, color, category, plate_number, verification_status, document_url, document_url_back, verified_at',
    )
    .order('created_at', { ascending: true });
  if (error) {
    throw error;
  }
  return data ?? [];
}

export async function saveUserVehicle(input: SaveVehicleInput): Promise<UserVehicle> {
  const payload = {
    make: input.make.trim(),
    model: input.model.trim(),
    year: input.year?.trim() || null,
    color: input.color?.trim() || null,
    category: input.category,
    plate_number: input.plate_number.trim().toUpperCase(),
    document_url: input.document_url ?? null,
    document_url_back: input.document_url_back ?? null,
  };

  const query = input.id
    ? supabase.from('user_vehicles').update(payload).eq('id', input.id).select().single()
    : supabase.auth.getUser().then(({ data: authData, error: authError }) => {
        if (authError || !authData.user) {
          throw authError ?? new Error('User session not found.');
        }
        return supabase
          .from('user_vehicles')
          .insert({ ...payload, user_id: authData.user.id })
          .select()
          .single();
      });
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data;
}

export async function attachVehicleVerification(
  input: SaveVehicleInput & {
    document_url?: string | null;
    document_url_back?: string | null;
  },
): Promise<void> {
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) {
    throw new Error('User session not found.');
  }
  const payload = {
    user_id: user.user.id,
    make: input.make.trim(),
    model: input.model.trim(),
    year: input.year?.trim() || null,
    color: input.color?.trim() || null,
    category: input.category,
    plate_number: input.plate_number.trim().toUpperCase(),
    document_url: input.document_url ?? null,
    document_url_back: input.document_url_back ?? null,
    verification_status: 'pending' as const,
  };
  const { error } = await supabase.from('user_vehicles').upsert(payload, {
    onConflict: 'user_id,plate_number',
  });
  if (error) {
    throw error;
  }
}
