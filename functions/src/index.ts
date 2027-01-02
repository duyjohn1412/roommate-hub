import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onRequest } from 'firebase-functions/v2/https';
import {
  ReceiptExtractionRequestError,
  ReceiptExtractionService,
} from './services/receiptExtractionService';

if (getApps().length === 0) {
  initializeApp();
}

const extractionService = new ReceiptExtractionService({
  verifyRoomMember: async (roomId: string, actorId: string) => {
    const snap = await getFirestore().doc(`rooms/${roomId}`).get();
    if (!snap.exists) return false;
    const memberIds = snap.data()?.memberIds;
    return Array.isArray(memberIds) && memberIds.includes(actorId);
  },
  loadStorageBytes: async (storagePath: string) => {
    const [buffer] = await getStorage().bucket().file(storagePath).download();
    return buffer;
  },
});

export const extractReceipt = onRequest(
  { cors: true, timeoutSeconds: 30, memory: '512MiB' },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const authHeader = req.headers.authorization ?? '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    let uid: string;
    try {
      const decoded = await getAuth().verifyIdToken(match[1]);
      uid = decoded.uid;
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
      return;
    }

    const body = (req.body ?? {}) as {
      roomId?: unknown;
      storagePath?: unknown;
      mimeType?: unknown;
    };

    if (typeof body.roomId !== 'string' || typeof body.mimeType !== 'string') {
      res.status(400).json({ error: 'roomId and mimeType are required.' });
      return;
    }

    try {
      const result = await extractionService.extract({
        actorId: uid,
        roomId: body.roomId,
        storagePath:
          typeof body.storagePath === 'string' ? body.storagePath : null,
        mimeType: body.mimeType,
      });
      res.status(200).json({
        extraction: result.extraction,
        warnings: result.warnings,
        needsReview: result.needsReview,
      });
    } catch (err) {
      if (err instanceof ReceiptExtractionRequestError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: 'Unable to process receipt right now. You can enter details manually.',
      });
    }
  },
);
