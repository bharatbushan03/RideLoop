import { supabase } from '@/lib/supabase';
import type { RoadPothole } from '@/types/database';
import { haversineDistanceMeters } from '@/utils/route';

const DUPLICATE_METERS = 25;

export type NewRoadPothole = {
  rideId: string;
  detectedBy: string;
  latitude: number;
  longitude: number;
  headingDeg: number | null;
  confidence: number;
  frameX: number;
  frameY: number;
  frameWidth: number;
  frameHeight: number;
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function frameBox(input: NewRoadPothole) {
  const x = clamp01(input.frameX);
  const y = clamp01(input.frameY);
  const width = Math.min(clamp01(input.frameWidth), 1 - x);
  const height = Math.min(clamp01(input.frameHeight), 1 - y);
  return {
    frame_x: x,
    frame_y: y,
    frame_width: Math.max(0.02, width),
    frame_height: Math.max(0.02, height),
  };
}

export function nearbyPothole(
  potholes: Pick<RoadPothole, 'latitude' | 'longitude'>[],
  point: { latitude: number; longitude: number },
): boolean {
  return potholes.some((pothole) => haversineDistanceMeters(pothole, point) < DUPLICATE_METERS);
}

export async function listRidePotholes(rideId: string): Promise<RoadPothole[]> {
  const { data, error } = await supabase
    .from('road_potholes')
    .select(
      'id, ride_id, detected_by, latitude, longitude, heading_deg, confidence, frame_x, frame_y, frame_width, frame_height, created_at',
    )
    .eq('ride_id', rideId)
    .order('created_at', { ascending: false })
    .limit(80);

  if (error) throw error;
  return data ?? [];
}

export async function saveRoadPothole(
  input: NewRoadPothole,
): Promise<RoadPothole | 'duplicate'> {
  const heading =
    input.headingDeg != null && input.headingDeg >= 0 && input.headingDeg < 360
      ? input.headingDeg
      : null;
  const { data, error } = await supabase
    .from('road_potholes')
    .insert({
      ride_id: input.rideId,
      detected_by: input.detectedBy,
      latitude: input.latitude,
      longitude: input.longitude,
      heading_deg: heading,
      confidence: Math.min(1, Math.max(0, input.confidence)),
      ...frameBox(input),
    })
    .select(
      'id, ride_id, detected_by, latitude, longitude, heading_deg, confidence, frame_x, frame_y, frame_width, frame_height, created_at',
    )
    .single();

  if (error) {
    if (error.message.includes('pothole_already_reported')) return 'duplicate';
    throw error;
  }
  return data;
}
