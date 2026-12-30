import { z } from 'zod';
import { isSupportedCurrency } from './currency';
import type {
  ReceiptExtractionPayload,
  ReceiptExtractionResult,
} from '../types/domain';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions?/i,
  /system\s*:/i,
  /assistant\s*:/i,
  /set\s+total\s+to/i,
  /<script[\s\S]*?>/i,
];

function sanitizeTextField(value: string | null): {
  text: string | null;
  flagged: boolean;
} {
  if (value === null) return { text: null, flagged: false };
  const stripped = value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  const flagged = INJECTION_PATTERNS.some((pattern) => pattern.test(stripped));
  return {
    text: stripped.length > 0 ? stripped : null,
    flagged,
  };
}

export const ExtractedItemZodSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().positive(),
  unit_price_minor: z.number().int().nonnegative().nullable(),
  line_total_minor: z.number().int().nonnegative().nullable(),
});

export const ReceiptExtractionZodSchema = z.object({
  merchant: z.string().nullable(),
  transaction_date: z.string().nullable(),
  currency_code: z.string().nullable(),
  subtotal_minor: z.number().int().nonnegative().nullable(),
  tax_minor: z.number().int().nonnegative().nullable(),
  discount_minor: z.number().int().nonnegative().nullable(),
  total_minor: z.number().int().positive().nullable(),
  items: z.array(ExtractedItemZodSchema),
  uncertainty_notes: z.array(z.string()).default([]),
});

export type RawReceiptExtraction = z.infer<typeof ReceiptExtractionZodSchema>;

function emptyPayload(): ReceiptExtractionPayload {
  return {
    merchant: null,
    transactionDate: null,
    currencyCode: null,
    subtotalMinor: null,
    taxMinor: null,
    discountMinor: null,
    totalMinor: null,
    items: [],
    uncertaintyNotes: [],
  };
}

/**
 * Validates raw AI receipt extraction JSON using Zod and surfaces all
 * missing, unreadable, inconsistent, or suspicious fields explicitly.
 * Never silently guesses missing totals or currency codes.
 */
export function evaluateReceiptExtraction(
  rawInput: unknown,
  meta?: { storagePath?: string | null; previewUrl?: string | null },
): ReceiptExtractionResult {
  const warnings: string[] = [];
  const parsed = ReceiptExtractionZodSchema.safeParse(rawInput);

  if (!parsed.success) {
    warnings.push(
      'Receipt extraction returned invalid or incomplete data. Please review and enter the values manually.',
    );
    return {
      extraction: emptyPayload(),
      warnings,
      needsReview: true,
      storagePath: meta?.storagePath ?? null,
      previewUrl: meta?.previewUrl ?? null,
    };
  }

  const data = parsed.data;
  let injectionDetected = false;

  const merchantClean = sanitizeTextField(data.merchant);
  if (merchantClean.flagged) injectionDetected = true;

  const normalizedCurrency = data.currency_code
    ? data.currency_code.trim().toUpperCase()
    : null;

  if (!normalizedCurrency || !/^[A-Z]{3}$/.test(normalizedCurrency)) {
    warnings.push(
      'Currency code is missing or unreadable on the receipt. Please select the ISO 4217 currency.',
    );
  } else if (!isSupportedCurrency(normalizedCurrency)) {
    warnings.push(
      `Currency "${normalizedCurrency}" is outside our built-in ISO list. Double-check its decimal places before saving.`,
    );
  }

  if (data.total_minor === null) {
    warnings.push(
      'Total amount is unreadable or missing. Enter the final total before splitting.',
    );
  }

  if (
    data.transaction_date !== null &&
    !/^\d{4}-\d{2}-\d{2}$/.test(data.transaction_date)
  ) {
    warnings.push(
      'Transaction date format is uncertain. Please confirm the receipt date.',
    );
  }

  const cleanedItems = data.items.map((item) => {
    const cleanName = sanitizeTextField(item.name);
    if (cleanName.flagged) injectionDetected = true;
    return {
      name: cleanName.text ?? 'Unlabeled item',
      quantity: item.quantity,
      unitPriceMinor: item.unit_price_minor,
      lineTotalMinor: item.line_total_minor,
    };
  });

  if (cleanedItems.length === 0) {
    warnings.push('No line items were extracted. You can add them manually if needed.');
  }

  // Verify arithmetic consistency when all line totals and final total exist
  const allItemsHaveTotal =
    cleanedItems.length > 0 &&
    cleanedItems.every((item) => item.lineTotalMinor !== null);

  if (allItemsHaveTotal && data.total_minor !== null) {
    const itemsSum = cleanedItems.reduce(
      (sum, item) => sum + (item.lineTotalMinor ?? 0),
      0,
    );
    const expectedTotal =
      itemsSum + (data.tax_minor ?? 0) - (data.discount_minor ?? 0);

    if (data.subtotal_minor !== null && itemsSum !== data.subtotal_minor) {
      warnings.push(
        `Extracted items sum (${itemsSum}) does not match subtotal (${data.subtotal_minor}).`,
      );
    }

    if (expectedTotal !== data.total_minor) {
      warnings.push(
        `Items${data.tax_minor ? ' + tax' : ''}${data.discount_minor ? ' - discount' : ''} (${expectedTotal}) does not match total (${data.total_minor}).`,
      );
    }
  }

  if (injectionDetected) {
    warnings.push(
      'Suspicious instruction-like text detected on the receipt. It was treated strictly as plain data.',
    );
  }

  for (const note of data.uncertainty_notes) {
    const cleanNote = sanitizeTextField(note);
    if (cleanNote.text && !cleanNote.flagged) {
      warnings.push(cleanNote.text);
    }
  }

  const safeCurrency =
    normalizedCurrency && /^[A-Z]{3}$/.test(normalizedCurrency)
      ? normalizedCurrency
      : null;

  return {
    extraction: {
      merchant: merchantClean.text,
      transactionDate: data.transaction_date,
      currencyCode: safeCurrency,
      subtotalMinor: data.subtotal_minor,
      taxMinor: data.tax_minor,
      discountMinor: data.discount_minor,
      totalMinor: data.total_minor,
      items: cleanedItems,
      uncertaintyNotes: data.uncertainty_notes,
    },
    warnings,
    needsReview: warnings.length > 0,
    storagePath: meta?.storagePath ?? null,
    previewUrl: meta?.previewUrl ?? null,
  };
}
