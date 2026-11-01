import { supabase } from '@/lib/supabase';
import type { DriverVerificationItemType } from '@/types/verification';

export type UploadDocumentOptions = {
  userId: string;
  verificationType: DriverVerificationItemType;
  uri: string;
  side?: 'front' | 'back';
};

function matchesDeclaredType(bytes: Uint8Array, contentType: string): boolean {
  if (bytes.length < 4) return false;
  if (contentType === 'application/pdf') {
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  if (contentType === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (contentType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (contentType === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

/** Uploads a driver document to the private driver-documents bucket. */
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

    if (verificationType !== 'vehicle' && verificationType !== 'insurance') {
      throw new Error('This document type cannot be uploaded.');
    }
    if (!/^[0-9a-f-]{36}$/i.test(userId)) {
      throw new Error('User session not found.');
    }

    const documentSide = side === 'back' ? 'back' : 'front';
    const timestamp = Date.now();
    const filename = `${verificationType}_${documentSide}_${timestamp}.${ext}`;

    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error('Could not read the selected file.');
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > 10 * 1024 * 1024) {
      throw new Error('Documents must be smaller than 10 MB.');
    }
    if (!matchesDeclaredType(new Uint8Array(arrayBuffer), contentType)) {
      throw new Error('Upload a JPEG, PNG, WebP, or PDF document.');
    }

    const primaryPath = `${userId}/${filename}`;
    const { error: primaryError } = await supabase.storage
      .from('driver-documents')
      .upload(primaryPath, arrayBuffer, {
        contentType,
        upsert: false,
      });

    if (primaryError) {
      throw new Error('Could not upload the document.');
    }

    const { data: signed, error: signError } = await supabase.storage
      .from('driver-documents')
      .createSignedUrl(primaryPath, 60 * 60);
    if (signError || !signed?.signedUrl) {
      throw new Error('Could not prepare the document for review.');
    }
    return signed.signedUrl;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown upload error';
    console.warn('[uploadDriverDocument] error:', message);
    throw new Error(message);
  }
}
