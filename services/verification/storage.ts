import { supabase } from '@/lib/supabase';
import type { DriverVerificationItemType } from '@/types/verification';

export type UploadDocumentOptions = {
  userId: string;
  verificationType: DriverVerificationItemType;
  uri: string;
  side?: 'front' | 'back';
};

/**
 * Uploads a verification document image to Supabase Storage.
 * Attempts upload to 'driver-documents' bucket first, and falls back to 'avatars' bucket
 * if 'driver-documents' is not yet initialized in the database.
 */
export async function uploadDriverDocument({
  userId,
  verificationType,
  uri,
  side = 'front',
}: UploadDocumentOptions): Promise<string> {
  try {
    const rawExt = uri.split('.').pop()?.split('?')[0]?.toLowerCase() ?? 'jpg';
    const ext =
      rawExt === 'png' ? 'png' : rawExt === 'webp' ? 'webp' : rawExt === 'pdf' ? 'pdf' : 'jpg';
    const contentType =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'pdf'
            ? 'application/pdf'
            : 'image/jpeg';

    const timestamp = Date.now();
    const filename = `${verificationType}_${side}_${timestamp}.${ext}`;

    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error(`Failed to read file: ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();

    // 1. Try 'driver-documents' bucket first
    const primaryPath = `${userId}/${filename}`;
    const { error: primaryError } = await supabase.storage
      .from('driver-documents')
      .upload(primaryPath, arrayBuffer, {
        contentType,
        upsert: true,
      });

    if (!primaryError) {
      const { data } = supabase.storage.from('driver-documents').getPublicUrl(primaryPath);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }

    // 2. Fallback to 'avatars' bucket if driver-documents bucket was not found
    const isBucketNotFound =
      primaryError?.message?.toLowerCase().includes('bucket') ||
      primaryError?.message?.toLowerCase().includes('not found') ||
      (primaryError as any)?.statusCode === '404' ||
      (primaryError as any)?.error === 'Bucket not found';

    if (isBucketNotFound) {
      const fallbackPath = `${userId}/driver-docs-${filename}`;
      const { error: fallbackError } = await supabase.storage
        .from('avatars')
        .upload(fallbackPath, arrayBuffer, {
          contentType,
          upsert: true,
        });

      if (!fallbackError) {
        const { data } = supabase.storage.from('avatars').getPublicUrl(fallbackPath);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }

      throw new Error(
        `Storage bucket 'driver-documents' not found. Please create the 'driver-documents' bucket in your Supabase Dashboard under Storage -> New Bucket (Public: ON), or run the latest database migration.`,
      );
    }

    throw new Error(primaryError?.message ?? 'Upload failed');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown upload error';
    console.warn('[uploadDriverDocument] error:', message);
    throw new Error(message);
  }
}
