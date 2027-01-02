import {
  extractReceiptWithGemini,
  GeminiServiceError,
  type ExtractReceiptGeminiInput,
  type GeminiUsageMetadata,
} from './geminiService';
import {
  validateGeminiReceiptOutput,
  type ValidatedReceiptExtraction,
} from './receiptValidationService';

export const ALLOWED_RECEIPT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
]);

export const MAX_RECEIPT_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export class ReceiptExtractionRequestError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ReceiptExtractionRequestError';
  }
}

export interface ExtractReceiptServiceInput {
  actorId: string;
  roomId: string;
  storagePath?: string | null;
  mimeType: string;
  imageBytes?: Buffer;
}

export interface ExtractReceiptServiceResult extends ValidatedReceiptExtraction {
  model: string;
  usage?: GeminiUsageMetadata;
}

export interface ReceiptExtractionDeps {
  loadStorageBytes: (storagePath: string) => Promise<Buffer>;
  verifyRoomMember: (roomId: string, actorId: string) => Promise<boolean>;
  callGemini?: (
    input: ExtractReceiptGeminiInput,
  ) => Promise<{ rawJson: unknown; model: string; usage?: GeminiUsageMetadata }>;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  now?: () => number;
}

export class ReceiptExtractionService {
  private readonly inFlight = new Map<
    string,
    Promise<ExtractReceiptServiceResult>
  >();
  private readonly rateBuckets = new Map<string, number[]>();

  constructor(private readonly deps: ReceiptExtractionDeps) {}

  private enforceRateLimit(actorId: string): void {
    const now = (this.deps.now ?? Date.now)();
    const windowMs = this.deps.rateLimitWindowMs ?? 60_000;
    const maxRequests = this.deps.rateLimitMax ?? 15;

    const existing = (this.rateBuckets.get(actorId) ?? []).filter(
      (ts) => now - ts < windowMs,
    );
    if (existing.length >= maxRequests) {
      this.rateBuckets.set(actorId, existing);
      throw new ReceiptExtractionRequestError(
        429,
        'Too many receipt scan requests. Please wait a minute and try again.',
      );
    }
    existing.push(now);
    this.rateBuckets.set(actorId, existing);
  }

  async extract(
    input: ExtractReceiptServiceInput,
  ): Promise<ExtractReceiptServiceResult> {
    const roomId = input.roomId.trim();
    const mimeType = input.mimeType.trim().toLowerCase();

    if (!roomId) {
      throw new ReceiptExtractionRequestError(400, 'Room ID is required.');
    }
    if (!ALLOWED_RECEIPT_MIME_TYPES.has(mimeType)) {
      throw new ReceiptExtractionRequestError(
        400,
        'Unsupported image format. Please use JPEG, PNG, WebP, or HEIC.',
      );
    }

    const isMember = await this.deps.verifyRoomMember(roomId, input.actorId);
    if (!isMember) {
      throw new ReceiptExtractionRequestError(
        403,
        'Only room members can scan receipts for this room.',
      );
    }

    const storagePath = input.storagePath?.trim() || null;
    if (storagePath && !storagePath.startsWith(`rooms/${roomId}/receipts/`)) {
      throw new ReceiptExtractionRequestError(
        403,
        'Invalid receipt storage path for this room.',
      );
    }

    if (!storagePath && !input.imageBytes) {
      throw new ReceiptExtractionRequestError(
        400,
        'Receipt image is required.',
      );
    }

    const dedupeKey = `${input.actorId}:${roomId}:${storagePath ?? 'inline'}`;
    const existingPromise = this.inFlight.get(dedupeKey);
    if (existingPromise) {
      return existingPromise;
    }

    this.enforceRateLimit(input.actorId);

    const run = (async (): Promise<ExtractReceiptServiceResult> => {
      const bytes =
        input.imageBytes ??
        (await this.deps.loadStorageBytes(storagePath as string));

      if (!bytes || bytes.length === 0) {
        throw new ReceiptExtractionRequestError(
          400,
          'Uploaded receipt image is empty.',
        );
      }
      if (bytes.length > MAX_RECEIPT_IMAGE_BYTES) {
        throw new ReceiptExtractionRequestError(
          400,
          'Receipt image exceeds the 10 MB size limit.',
        );
      }

      const callGemini = this.deps.callGemini ?? extractReceiptWithGemini;
      try {
        const geminiResult = await callGemini({
          imageBase64: bytes.toString('base64'),
          mimeType,
        });
        const validated = validateGeminiReceiptOutput(geminiResult.rawJson);
        return {
          ...validated,
          model: geminiResult.model,
          usage: geminiResult.usage,
        };
      } catch (err) {
        if (err instanceof GeminiServiceError) {
          const statusByCode: Record<GeminiServiceError['code'], number> = {
            MISSING_API_KEY: 500,
            AUTH_ERROR: 502,
            RATE_LIMITED: 429,
            TIMEOUT: 504,
            NETWORK_ERROR: 503,
            INVALID_RESPONSE: 502,
            UPSTREAM_ERROR: 502,
          };
          throw new ReceiptExtractionRequestError(
            statusByCode[err.code],
            err.message,
          );
        }
        throw err;
      }
    })();

    this.inFlight.set(dedupeKey, run);
    try {
      return await run;
    } finally {
      this.inFlight.delete(dedupeKey);
    }
  }
}
