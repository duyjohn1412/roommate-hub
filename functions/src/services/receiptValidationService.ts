import { z } from 'zod';

const CURRENCY_EXPONENTS: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  JPY: 0,
  KRW: 0,
  VND: 0,
  CAD: 2,
  AUD: 2,
  SGD: 2,
  CHF: 2,
  CNY: 2,
  INR: 2,
  THB: 2,
  MYR: 2,
  PHP: 2,
  IDR: 0,
  KWD: 3,
  BHD: 3,
};

export function getCurrencyExponent(code: string | null): number {
  if (!code) return 2;
  return CURRENCY_EXPONENTS[code.toUpperCase()] ?? 2;
}

export const GeminiReceiptItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().finite().positive(),
  unit_price: z.number().finite().nonnegative().nullable(),
  line_total: z.number().finite().nonnegative().nullable(),
});

export const GeminiReceiptJsonSchema = z.object({
  merchant: z.string().nullable(),
  date: z.string().nullable(),
  currency: z.string().nullable(),
  items: z.array(GeminiReceiptItemSchema).default([]),
  subtotal: z.number().finite().nonnegative().nullable(),
  tax: z.number().finite().nonnegative().nullable(),
  discount: z.number().finite().nonnegative().nullable(),
  total: z.number().finite().nonnegative().nullable(),
  receipt_number: z.string().nullable().optional().default(null),
  other_charges: z.number().finite().nonnegative().nullable().optional().default(null),
  uncertainty_notes: z.array(z.string()).optional().default([]),
});

export interface ValidatedReceiptExtraction {
  extraction: {
    merchant: string | null;
    transaction_date: string | null;
    currency_code: string | null;
    subtotal_minor: number | null;
    tax_minor: number | null;
    discount_minor: number | null;
    total_minor: number | null;
    receipt_number: string | null;
    other_charges_minor: number | null;
    items: Array<{
      name: string;
      quantity: number;
      unit_price_minor: number | null;
      line_total_minor: number | null;
    }>;
    uncertainty_notes: string[];
  };
  warnings: string[];
  needsReview: boolean;
}

/**
 * Converts a finite non-negative decimal number to integer minor units
 * using fixed decimal string scaling (no floating-point multiplication drift).
 */
export function decimalToMinorUnits(
  value: number | null | undefined,
  exponent: number,
): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value < 0) return null;
  const fixed = value.toFixed(exponent);
  if (exponent === 0) {
    return Number.parseInt(fixed, 10);
  }
  const [whole, frac = ''] = fixed.split('.');
  const scaled = `${whole}${frac.padEnd(exponent, '0').slice(0, exponent)}`;
  return Number.parseInt(scaled, 10);
}

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function validateGeminiReceiptOutput(
  rawInput: unknown,
): ValidatedReceiptExtraction {
  const parsed = GeminiReceiptJsonSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      extraction: {
        merchant: null,
        transaction_date: null,
        currency_code: null,
        subtotal_minor: null,
        tax_minor: null,
        discount_minor: null,
        total_minor: null,
        receipt_number: null,
        other_charges_minor: null,
        items: [],
        uncertainty_notes: [],
      },
      warnings: [
        'AI returned incomplete or invalid receipt data. Please review and enter values manually.',
      ],
      needsReview: true,
    };
  }

  const data = parsed.data;
  const warnings: string[] = [...data.uncertainty_notes];

  const currencyCode = data.currency
    ? data.currency.trim().toUpperCase()
    : null;

  if (!currencyCode || !/^[A-Z]{3}$/.test(currencyCode)) {
    warnings.push(
      'Currency could not be identified from the receipt. Please select the currency.',
    );
  } else if (!(currencyCode in CURRENCY_EXPONENTS)) {
    warnings.push(
      `Currency "${currencyCode}" is not in the standard currency list. Please verify decimal precision.`,
    );
  }

  const exponent = getCurrencyExponent(currencyCode);

  if (data.date !== null && !isValidIsoDate(data.date.trim())) {
    warnings.push('Receipt date format is uncertain. Please confirm the date.');
  }

  const items = data.items.map((item) => {
    const unitMinor = decimalToMinorUnits(item.unit_price, exponent);
    const lineMinor = decimalToMinorUnits(item.line_total, exponent);
    if (unitMinor !== null && lineMinor !== null) {
      const expectedLine = Math.round(item.quantity * unitMinor);
      if (Math.abs(expectedLine - lineMinor) > 1) {
        warnings.push(
          `Item "${item.name}" quantity × unit price (${expectedLine}) differs from line total (${lineMinor}).`,
        );
      }
    }
    return {
      name: item.name.trim(),
      quantity: item.quantity,
      unit_price_minor: unitMinor,
      line_total_minor: lineMinor,
    };
  });

  if (items.length === 0) {
    warnings.push('No line items were detected. You can add items manually.');
  }

  const subtotalMinor = decimalToMinorUnits(data.subtotal, exponent);
  const taxMinor = decimalToMinorUnits(data.tax, exponent);
  const discountMinor = decimalToMinorUnits(data.discount, exponent);
  const otherChargesMinor = decimalToMinorUnits(data.other_charges, exponent);
  const totalMinor = decimalToMinorUnits(data.total, exponent);

  if (totalMinor === null || totalMinor <= 0) {
    warnings.push('Final total is missing or unreadable. Please enter the total.');
  }

  const allItemsHaveLineTotal =
    items.length > 0 && items.every((i) => i.line_total_minor !== null);

  if (allItemsHaveLineTotal) {
    const itemsSum = items.reduce(
      (sum, item) => sum + (item.line_total_minor ?? 0),
      0,
    );
    if (subtotalMinor !== null && itemsSum !== subtotalMinor) {
      warnings.push(
        `Items sum (${itemsSum}) does not match extracted subtotal (${subtotalMinor}).`,
      );
    }
    if (totalMinor !== null) {
      const base = subtotalMinor ?? itemsSum;
      const expectedTotal =
        base + (taxMinor ?? 0) + (otherChargesMinor ?? 0) - (discountMinor ?? 0);
      if (expectedTotal !== totalMinor) {
        warnings.push(
          `Receipt figures (${expectedTotal}) do not match final total (${totalMinor}).`,
        );
      }
    }
  }

  return {
    extraction: {
      merchant: data.merchant ? data.merchant.trim() || null : null,
      transaction_date: data.date ? data.date.trim() || null : null,
      currency_code:
        currencyCode && /^[A-Z]{3}$/.test(currencyCode) ? currencyCode : null,
      subtotal_minor: subtotalMinor,
      tax_minor: taxMinor,
      discount_minor: discountMinor,
      total_minor: totalMinor !== null && totalMinor > 0 ? totalMinor : null,
      receipt_number: data.receipt_number
        ? data.receipt_number.trim() || null
        : null,
      other_charges_minor: otherChargesMinor,
      items,
      uncertainty_notes: data.uncertainty_notes,
    },
    warnings,
    needsReview: true,
  };
}
