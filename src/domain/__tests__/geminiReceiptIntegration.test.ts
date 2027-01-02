import { describe, expect, it } from 'vitest';
import {
  extractReceiptWithGemini,
  GeminiServiceError,
  getGeminiConfig,
  type GeminiClientLike,
} from '../../../functions/src/services/geminiService';
import {
  decimalToMinorUnits,
  validateGeminiReceiptOutput,
} from '../../../functions/src/services/receiptValidationService';
import {
  ReceiptExtractionRequestError,
  ReceiptExtractionService,
} from '../../../functions/src/services/receiptExtractionService';
import { evaluateReceiptExtraction } from '../receiptSchema';

describe('Gemini AI Receipt Integration (mocked)', () => {
  it('throws MISSING_API_KEY when GEMINI_API_KEY is absent', () => {
    expect(() => getGeminiConfig({ GEMINI_API_KEY: '' })).toThrowError(
      GeminiServiceError,
    );
    try {
      getGeminiConfig({});
    } catch (err) {
      expect((err as GeminiServiceError).code).toBe('MISSING_API_KEY');
    }
  });

  it('extracts valid receipt JSON using mocked Gemini client and logs usage safely', async () => {
    const logged: Array<{ model: string; latencyMs: number }> = [];
    const mockClient: GeminiClientLike = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            merchant: 'Fresh Mart',
            date: '2027-01-02',
            currency: 'USD',
            items: [
              { name: 'Milk', quantity: 2, unit_price: 3.0, line_total: 6.0 },
            ],
            subtotal: 6.0,
            tax: 0.5,
            discount: 0,
            total: 6.5,
            receipt_number: 'R-102',
          }),
          usageMetadata: {
            promptTokenCount: 120,
            candidatesTokenCount: 45,
            totalTokenCount: 165,
          },
        }),
      },
    };

    const res = await extractReceiptWithGemini({
      imageBase64: 'ZmFrZQ==',
      mimeType: 'image/jpeg',
      env: { GEMINI_API_KEY: 'test-key-only', GEMINI_MODEL: 'gemini-2.5-flash' },
      client: mockClient,
      logger: (meta) => logged.push({ model: meta.model, latencyMs: meta.latencyMs }),
    });

    expect(res.model).toBe('gemini-2.5-flash');
    expect(res.usage?.totalTokenCount).toBe(165);
    expect(logged).toHaveLength(1);

    const validated = validateGeminiReceiptOutput(res.rawJson);
    expect(validated.extraction.merchant).toBe('Fresh Mart');
    expect(validated.extraction.currency_code).toBe('USD');
    expect(validated.extraction.total_minor).toBe(650);
    expect(validated.extraction.items[0].line_total_minor).toBe(600);
    expect(validated.warnings).toHaveLength(0);
  });

  it('preserves null for missing or unreadable fields without fabricating values', () => {
    const validated = validateGeminiReceiptOutput({
      merchant: null,
      date: null,
      currency: null,
      items: [],
      subtotal: null,
      tax: null,
      discount: null,
      total: null,
      receipt_number: null,
      uncertainty_notes: ['Receipt bottom is cropped.'],
    });

    expect(validated.extraction.merchant).toBeNull();
    expect(validated.extraction.currency_code).toBeNull();
    expect(validated.extraction.total_minor).toBeNull();
    expect(validated.needsReview).toBe(true);
    expect(validated.warnings).toContain('Receipt bottom is cropped.');
  });

  it('throws INVALID_RESPONSE on malformed JSON from Gemini', async () => {
    const mockClient: GeminiClientLike = {
      models: {
        generateContent: async () => ({ text: 'not valid json {{{' }),
      },
    };

    await expect(
      extractReceiptWithGemini({
        imageBase64: 'ZmFrZQ==',
        mimeType: 'image/png',
        env: { GEMINI_API_KEY: 'test-key-only' },
        client: mockClient,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('flags mismatched totals while preserving extracted figures and currency precision', () => {
    expect(decimalToMinorUnits(12.34, 2)).toBe(1234);
    expect(decimalToMinorUnits(1500, 0)).toBe(1500); // JPY / VND
    expect(decimalToMinorUnits(1.25, 3)).toBe(1250); // KWD

    const validated = validateGeminiReceiptOutput({
      merchant: 'Tokyo Ramen',
      date: '2027-01-02',
      currency: 'JPY',
      items: [{ name: 'Ramen', quantity: 1, unit_price: 1000, line_total: 1000 }],
      subtotal: 1000,
      tax: 100,
      discount: 0,
      total: 1500,
      receipt_number: null,
    });

    expect(validated.extraction.total_minor).toBe(1500);
    expect(validated.warnings.some((w) => w.includes('do not match final total'))).toBe(
      true,
    );
  });

  it('retries transient timeouts and succeeds within retry budget', async () => {
    let calls = 0;
    const mockClient: GeminiClientLike = {
      models: {
        generateContent: async () => {
          calls += 1;
          if (calls === 1) {
            throw new Error('Request timeout exceeded');
          }
          return {
            text: JSON.stringify({
              merchant: 'Corner Cafe',
              date: '2027-01-02',
              currency: 'USD',
              items: [],
              subtotal: null,
              tax: null,
              discount: null,
              total: 8.5,
              receipt_number: null,
            }),
          };
        },
      },
    };

    const res = await extractReceiptWithGemini({
      imageBase64: 'ZmFrZQ==',
      mimeType: 'image/webp',
      env: { GEMINI_API_KEY: 'test-key-only' },
      client: mockClient,
      maxRetries: 2,
      sleep: async () => {},
    });

    expect(calls).toBe(2);
    expect((res.rawJson as { total: number }).total).toBe(8.5);
  });

  it('rejects unauthorized non-members, deduplicates concurrent calls, and enforces rate limits', async () => {
    let geminiCalls = 0;
    const service = new ReceiptExtractionService({
      verifyRoomMember: async (_roomId, actorId) => actorId === 'member-1',
      loadStorageBytes: async () => Buffer.from('fake-jpeg-bytes'),
      rateLimitMax: 2,
      rateLimitWindowMs: 60_000,
      callGemini: async () => {
        geminiCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return {
          model: 'gemini-2.5-flash',
          rawJson: {
            merchant: 'Store',
            date: '2027-01-02',
            currency: 'USD',
            items: [],
            subtotal: null,
            tax: null,
            discount: null,
            total: 10.0,
            receipt_number: null,
          },
        };
      },
    });

    // Unauthorized non-member
    await expect(
      service.extract({
        actorId: 'outsider-9',
        roomId: 'room-1',
        storagePath: 'rooms/room-1/receipts/r1.jpg',
        mimeType: 'image/jpeg',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    // Concurrent duplicate requests share one Gemini call
    const [a, b] = await Promise.all([
      service.extract({
        actorId: 'member-1',
        roomId: 'room-1',
        storagePath: 'rooms/room-1/receipts/r1.jpg',
        mimeType: 'image/jpeg',
      }),
      service.extract({
        actorId: 'member-1',
        roomId: 'room-1',
        storagePath: 'rooms/room-1/receipts/r1.jpg',
        mimeType: 'image/jpeg',
      }),
    ]);
    expect(geminiCalls).toBe(1);
    expect(a.extraction.total_minor).toBe(1000);
    expect(b.extraction.total_minor).toBe(1000);

    // Second distinct request allowed; third hits rate limit (max 2)
    await service.extract({
      actorId: 'member-1',
      roomId: 'room-1',
      storagePath: 'rooms/room-1/receipts/r2.jpg',
      mimeType: 'image/jpeg',
    });

    await expect(
      service.extract({
        actorId: 'member-1',
        roomId: 'room-1',
        storagePath: 'rooms/room-1/receipts/r3.jpg',
        mimeType: 'image/jpeg',
      }),
    ).rejects.toBeInstanceOf(ReceiptExtractionRequestError);
  });

  it('supports safe manual-entry fallback when AI extraction returns empty fields', () => {
    const fallback = evaluateReceiptExtraction({
      merchant: null,
      transaction_date: '2027-01-02',
      currency_code: null,
      subtotal_minor: null,
      tax_minor: null,
      discount_minor: null,
      total_minor: null,
      items: [],
      uncertainty_notes: ['Manual entry fallback'],
    });
    expect(fallback.needsReview).toBe(true);
    expect(fallback.extraction.totalMinor).toBeNull();
    expect(fallback.warnings.length).toBeGreaterThan(0);
  });
});
