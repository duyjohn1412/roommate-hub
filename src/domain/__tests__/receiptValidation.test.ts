import { describe, expect, it } from 'vitest';
import {
  MAX_RECEIPT_FILE_SIZE_BYTES,
  validateReceiptImageAsset,
} from '../receiptValidation';

describe('receiptValidation', () => {
  it('accepts valid JPEG, PNG, WEBP, and HEIC receipt images within size limit', () => {
    expect(
      validateReceiptImageAsset({
        uri: 'file:///receipts/bill.jpg',
        mimeType: 'image/jpeg',
        fileSize: 1024 * 500,
      }),
    ).toEqual({ ok: true, mimeType: 'image/jpeg' });

    expect(
      validateReceiptImageAsset({
        uri: 'file:///receipts/bill.heic',
        mimeType: 'image/heic',
      }),
    ).toEqual({ ok: true, mimeType: 'image/heic' });

    expect(
      validateReceiptImageAsset({
        uri: 'file:///receipts/bill.png',
      }),
    ).toEqual({ ok: true, mimeType: 'image/png' });
  });

  it('rejects missing URIs, unsupported formats, and oversized images', () => {
    expect(validateReceiptImageAsset({ uri: '   ' }).ok).toBe(false);
    expect(
      validateReceiptImageAsset({
        uri: 'file:///receipts/doc.pdf',
        mimeType: 'application/pdf',
      }).ok,
    ).toBe(false);
    expect(
      validateReceiptImageAsset({
        uri: 'file:///receipts/huge.jpg',
        mimeType: 'image/jpeg',
        fileSize: MAX_RECEIPT_FILE_SIZE_BYTES + 1,
      }).ok,
    ).toBe(false);
  });
});
