import { describe, expect, it } from 'vitest';
import {
  checkReceiptTotalMismatch,
  computeExpectedReceiptTotalMinor,
  parseOptionalMinor,
  sumReviewItemsMinor,
  validateReviewedReceipt,
  type ReviewReceiptItemDraft,
} from '../receiptReview';

const SAMPLE_ITEMS: ReviewReceiptItemDraft[] = [
  {
    id: '1',
    name: 'Milk',
    quantity: 2,
    unitPriceMinor: 350,
    lineTotalMinor: 700,
  },
  {
    id: '2',
    name: 'Bread',
    quantity: 1,
    unitPriceMinor: 450,
    lineTotalMinor: 450,
  },
];

describe('receiptReview', () => {
  it('sums item totals and computes expected total with tax and discount', () => {
    const subtotal = sumReviewItemsMinor(SAMPLE_ITEMS);
    expect(subtotal).toBe(1150);
    expect(
      computeExpectedReceiptTotalMinor({
        subtotalMinor: subtotal,
        taxMinor: 100,
        discountMinor: 50,
      }),
    ).toBe(1200);
  });

  it('detects mismatch when item totals + tax - discount differ from final total', () => {
    const mismatch = checkReceiptTotalMismatch({
      items: SAMPLE_ITEMS,
      subtotalMinor: 1150,
      taxMinor: 100,
      discountMinor: 0,
      finalTotalMinor: 1400,
    });
    expect(mismatch.hasMismatch).toBe(true);
    expect(mismatch.expectedTotalMinor).toBe(1250);
    expect(mismatch.diffMinor).toBe(150);
  });

  it('parses optional minor amounts and validates reviewed receipt fields', () => {
    expect(parseOptionalMinor('', 'USD')).toEqual({ ok: true, minor: 0 });
    expect(parseOptionalMinor('12.50', 'USD')).toEqual({ ok: true, minor: 1250 });
    expect(
      validateReviewedReceipt({
        merchant: '',
        transactionDate: '2027-01-02',
        finalTotalMinor: 1000,
      }),
    ).toBe('Please enter a merchant or receipt name.');
    expect(
      validateReviewedReceipt({
        merchant: 'Trader Joes',
        transactionDate: '01/02/2027',
        finalTotalMinor: 1000,
      }),
    ).toBe('Receipt date must use YYYY-MM-DD format.');
    expect(
      validateReviewedReceipt({
        merchant: 'Trader Joes',
        transactionDate: '2027-01-02',
        finalTotalMinor: 1000,
      }),
    ).toBeNull();
  });
});
