import { supabase } from '@/lib/supabase';

/** Gets the transport hub coordinates for a user's organization. */
export async function getOrganizationTransportHub(
  organizationId: string,
): Promise<{ latitude: number; longitude: number; name: string } | null> {
  const { data, error } = await supabase
    .from('organizations')
    .select('name, transport_hub_lat, transport_hub_lng')
    .eq('id', organizationId)
    .single();

  if (error || !data) {
    return null;
  }

  return {
    latitude: data.transport_hub_lat ?? 0,
    longitude: data.transport_hub_lng ?? 0,
    name: data.name ?? 'Unknown Hub',
  };
}

/** Gets the organization name for display. */
export async function getOrganizationName(organizationId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('organizations')
    .select('name')
    .eq('id', organizationId)
    .single();

  if (error || !data) {
    return null;
  }

  return data.name;
}

/** Gets the user's organization from their profile. */
export async function getUserOrganization(userId: string): Promise<{
  id: string;
  name: string;
  hub: { latitude: number; longitude: number; name: string } | null;
} | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', userId)
    .single();

  if (error || !data || !data.organization_id) {
    return null;
  }

  const hub = await getOrganizationTransportHub(data.organization_id);
  const organization = await getOrganizationName(data.organization_id);

  return {
    id: data.organization_id,
    name: organization ?? 'Unknown organization',
    hub,
  };
}
