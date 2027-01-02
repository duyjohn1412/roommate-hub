import { parseMajorToMinor } from './currency';

export interface ReviewReceiptItemDraft {
  id: string;
  name: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

export interface ReviewedReceiptDraft {
  merchant: string;
  transactionDate: string;
  currencyCode: string;
  items: ReviewReceiptItemDraft[];
  subtotalMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
  warnings: string[];
  needsReview: boolean;
  storagePath: string | null;
  previewUrl: string | null;
  localUri: string;
}

export function sumReviewItemsMinor(items: ReviewReceiptItemDraft[]): number {
  return items.reduce((sum, item) => sum + item.lineTotalMinor, 0);
}

export function computeExpectedReceiptTotalMinor(params: {
  subtotalMinor: number;
  taxMinor: number;
  discountMinor: number;
}): number {
  return Math.max(
    0,
    params.subtotalMinor + params.taxMinor - params.discountMinor,
  );
}

export function checkReceiptTotalMismatch(params: {
  items: ReviewReceiptItemDraft[];
  subtotalMinor: number;
  taxMinor: number;
  discountMinor: number;
  finalTotalMinor: number;
}): { hasMismatch: boolean; expectedTotalMinor: number; diffMinor: number } {
  if (params.items.length === 0) {
    return {
      hasMismatch: false,
      expectedTotalMinor: params.finalTotalMinor,
      diffMinor: 0,
    };
  }
  const itemsSum = sumReviewItemsMinor(params.items);
  const expectedTotalMinor = computeExpectedReceiptTotalMinor({
    subtotalMinor: itemsSum,
    taxMinor: params.taxMinor,
    discountMinor: params.discountMinor,
  });
  const diffMinor = params.finalTotalMinor - expectedTotalMinor;
  return {
    hasMismatch: diffMinor !== 0,
    expectedTotalMinor,
    diffMinor,
  };
}

export function parseOptionalMinor(
  rawInput: string,
  currencyCode: string,
): { ok: true; minor: number } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: true, minor: 0 };
  }
  try {
    const minor = parseMajorToMinor(trimmed, currencyCode);
    return { ok: true, minor };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid amount',
    };
  }
}

export function validateReviewedReceipt(params: {
  merchant: string;
  transactionDate: string;
  finalTotalMinor: number | null;
}): string | null {
  if (!params.merchant.trim()) {
    return 'Please enter a merchant or receipt name.';
  }
  if (
    params.transactionDate.trim() &&
    !/^\d{4}-\d{2}-\d{2}$/.test(params.transactionDate.trim())
  ) {
    return 'Receipt date must use YYYY-MM-DD format.';
  }
  if (params.finalTotalMinor === null || params.finalTotalMinor <= 0) {
    return 'Final total must be greater than zero.';
  }
  return null;
}
