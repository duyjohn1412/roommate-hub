import { GoogleGenAI, Type } from '@google/genai';

export type GeminiErrorCode =
  | 'MISSING_API_KEY'
  | 'AUTH_ERROR'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'
  | 'UPSTREAM_ERROR';

export class GeminiServiceError extends Error {
  constructor(
    public readonly code: GeminiErrorCode,
    message: string,
    public readonly retryable: boolean = false,
  ) {
    super(message);
    this.name = 'GeminiServiceError';
  }
}

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

export interface GeminiClientLike {
  models: {
    generateContent: (params: {
      model: string;
      contents: unknown;
      config?: Record<string, unknown>;
    }) => Promise<{
      text?: string;
      usageMetadata?: GeminiUsageMetadata;
    }>;
  };
}

export interface ExtractReceiptGeminiInput {
  imageBase64: string;
  mimeType: string;
  timeoutMs?: number;
  maxRetries?: number;
  env?: Record<string, string | undefined>;
  client?: GeminiClientLike;
  sleep?: (ms: number) => Promise<void>;
  logger?: (meta: {
    model: string;
    latencyMs: number;
    usage?: GeminiUsageMetadata;
  }) => void;
}

export interface ExtractReceiptGeminiOutput {
  rawJson: unknown;
  model: string;
  usage?: GeminiUsageMetadata;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export const RECEIPT_EXTRACTION_PROMPT = [
  'You are a receipt information extraction assistant.',
  'Extract ONLY information visibly printed on the receipt image into the required JSON schema.',
  'Rules:',
  '- Never invent, guess, or fabricate missing items, prices, dates, or totals.',
  '- Use null for any field that is missing or unreadable.',
  '- Do not assume a currency if no currency symbol or ISO code is visible.',
  '- Format date as YYYY-MM-DD when readable; otherwise return null.',
  '- Use uppercase 3-letter ISO 4217 currency code (e.g. USD, EUR, JPY, VND) when identifiable; otherwise null.',
  '- Preserve original printed decimal precision on prices and totals.',
  '- If any part of the receipt is blurry, cropped, or uncertain, add a brief note in uncertainty_notes.',
].join('\n');

const RECEIPT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    merchant: { type: Type.STRING, nullable: true },
    date: { type: Type.STRING, nullable: true },
    currency: { type: Type.STRING, nullable: true },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unit_price: { type: Type.NUMBER, nullable: true },
          line_total: { type: Type.NUMBER, nullable: true },
        },
        required: ['name', 'quantity', 'unit_price', 'line_total'],
      },
    },
    subtotal: { type: Type.NUMBER, nullable: true },
    tax: { type: Type.NUMBER, nullable: true },
    discount: { type: Type.NUMBER, nullable: true },
    total: { type: Type.NUMBER, nullable: true },
    receipt_number: { type: Type.STRING, nullable: true },
    other_charges: { type: Type.NUMBER, nullable: true },
    uncertainty_notes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'merchant',
    'date',
    'currency',
    'items',
    'subtotal',
    'tax',
    'discount',
    'total',
    'receipt_number',
  ],
};

export function getGeminiConfig(
  env: Record<string, string | undefined> = process.env,
): GeminiConfig {
  const apiKey = (env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new GeminiServiceError(
      'MISSING_API_KEY',
      'Gemini API key is not configured on the server.',
      false,
    );
  }
  const model = (env.GEMINI_MODEL ?? '').trim() || DEFAULT_GEMINI_MODEL;
  return { apiKey, model };
}

function classifyGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (lower.includes('timeout') || lower.includes('aborted')) {
    return new GeminiServiceError(
      'TIMEOUT',
      'Receipt analysis timed out. Please try again.',
      true,
    );
  }
  if (
    lower.includes('api key') ||
    lower.includes('unauthorized') ||
    lower.includes('permission') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return new GeminiServiceError(
      'AUTH_ERROR',
      'AI receipt service authentication failed.',
      false,
    );
  }
  if (lower.includes('429') || lower.includes('rate') || lower.includes('quota')) {
    return new GeminiServiceError(
      'RATE_LIMITED',
      'AI receipt service is temporarily busy. Please try again shortly.',
      true,
    );
  }
  if (
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('unavailable') ||
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('econnreset')
  ) {
    return new GeminiServiceError(
      'NETWORK_ERROR',
      'Temporary connection error while reading receipt.',
      true,
    );
  }
  return new GeminiServiceError(
    'UPSTREAM_ERROR',
    'Could not read this receipt right now.',
    false,
  );
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new GeminiServiceError(
              'TIMEOUT',
              'Receipt analysis timed out. Please try again.',
              true,
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function extractReceiptWithGemini(
  input: ExtractReceiptGeminiInput,
): Promise<ExtractReceiptGeminiOutput> {
  const { apiKey, model } = getGeminiConfig(input.env);
  const timeoutMs = input.timeoutMs ?? 20_000;
  const maxRetries = input.maxRetries ?? 2;
  const sleep = input.sleep ?? defaultSleep;

  const client: GeminiClientLike =
    input.client ??
    (new GoogleGenAI({ apiKey }) as unknown as GeminiClientLike);

  let lastError: GeminiServiceError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const startedAt = Date.now();
    try {
      const response = await withTimeout(
        client.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { text: RECEIPT_EXTRACTION_PROMPT },
                {
                  inlineData: {
                    mimeType: input.mimeType,
                    data: input.imageBase64,
                  },
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: RECEIPT_RESPONSE_SCHEMA,
            temperature: 0.1,
          },
        }),
        timeoutMs,
      );

      if (input.logger) {
        input.logger({
          model,
          latencyMs: Date.now() - startedAt,
          usage: response.usageMetadata,
        });
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new GeminiServiceError(
          'INVALID_RESPONSE',
          'AI returned an empty receipt response.',
          false,
        );
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        throw new GeminiServiceError(
          'INVALID_RESPONSE',
          'AI returned malformed receipt JSON.',
          false,
        );
      }

      return {
        rawJson,
        model,
        usage: response.usageMetadata,
      };
    } catch (err) {
      const classified = classifyGeminiError(err);
      lastError = classified;
      if (!classified.retryable || attempt >= maxRetries) {
        throw classified;
      }
      await sleep(300 * 2 ** attempt);
    }
  }

  throw (
    lastError ??
    new GeminiServiceError(
      'UPSTREAM_ERROR',
      'Could not read this receipt right now.',
      false,
    )
  );
}
