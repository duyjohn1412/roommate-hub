export type AllowedReceiptMime =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/heic';

export const ALLOWED_RECEIPT_MIME_TYPES: readonly AllowedReceiptMime[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
] as const;

export const MAX_RECEIPT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ReceiptImageCandidate {
  uri: string;
  mimeType?: string | null;
  fileSize?: number | null;
}

export type ReceiptImageValidationResult =
  | { ok: true; mimeType: AllowedReceiptMime }
  | { ok: false; reason: string };

function inferMimeFromUri(uri: string): AllowedReceiptMime | null {
  const clean = uri.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.heic') || clean.endsWith('.heif')) return 'image/heic';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.startsWith('data:image/png')) return 'image/png';
  if (clean.startsWith('data:image/webp')) return 'image/webp';
  if (clean.startsWith('data:image/jpeg')) return 'image/jpeg';
  return null;
}

export function validateReceiptImageAsset(
  candidate: ReceiptImageCandidate | null | undefined,
): ReceiptImageValidationResult {
  if (!candidate || !candidate.uri || !candidate.uri.trim()) {
    return { ok: false, reason: 'Please select a valid receipt image.' };
  }

  const rawMime = candidate.mimeType?.trim().toLowerCase() ?? null;
  let resolvedMime: AllowedReceiptMime | null = null;

  if (rawMime) {
    if (
      (ALLOWED_RECEIPT_MIME_TYPES as readonly string[]).includes(rawMime)
    ) {
      resolvedMime = rawMime as AllowedReceiptMime;
    } else if (rawMime === 'image/jpg') {
      resolvedMime = 'image/jpeg';
    } else {
      return {
        ok: false,
        reason:
          'Please select a valid receipt image (JPEG, PNG, WEBP, or HEIC).',
      };
    }
  } else {
    resolvedMime = inferMimeFromUri(candidate.uri) ?? 'image/jpeg';
  }

  if (
    typeof candidate.fileSize === 'number' &&
    candidate.fileSize > MAX_RECEIPT_FILE_SIZE_BYTES
  ) {
    return {
      ok: false,
      reason: 'Receipt image exceeds the 10 MB size limit. Please choose a smaller image.',
    };
  }

  return { ok: true, mimeType: resolvedMime };
}
