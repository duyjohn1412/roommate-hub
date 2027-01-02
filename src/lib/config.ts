/**
 * Public client-side Firebase Web App identifiers for `roommate-hub-cosmo-2027`.
 * Per Firebase docs, these values identify the Firebase app publicly — data access
 * is strictly protected by Firebase Authentication and `firestore.rules` (not by
 * hiding these client identifiers).
 *
 * Local `.env` values (`EXPO_PUBLIC_FIREBASE_*`) override these defaults if set.
 * IMPORTANT: Never add server/private secrets (e.g. `GEMINI_API_KEY`) to this file.
 */
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDyB333-VjWA2gpnGeBc3PdnYENgL1mYB4',
  authDomain: 'roommate-hub-cosmo-2027.firebaseapp.com',
  projectId: 'roommate-hub-cosmo-2027',
  storageBucket: 'roommate-hub-cosmo-2027.firebasestorage.app',
  messagingSenderId: '276266746789',
  appId: '1:276266746789:web:dc4524b1a83cbeefe85e4c',
} as const;

const firebaseApiKey =
  process.env.EXPO_PUBLIC_FIREBASE_API_KEY?.trim() || DEFAULT_FIREBASE_CONFIG.apiKey;
const firebaseAuthDomain =
  process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || DEFAULT_FIREBASE_CONFIG.authDomain;
const firebaseProjectId =
  process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID?.trim() || DEFAULT_FIREBASE_CONFIG.projectId;
const firebaseStorageBucket =
  process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ||
  DEFAULT_FIREBASE_CONFIG.storageBucket;
const firebaseMessagingSenderId =
  process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ||
  DEFAULT_FIREBASE_CONFIG.messagingSenderId;
const firebaseAppId =
  process.env.EXPO_PUBLIC_FIREBASE_APP_ID?.trim() || DEFAULT_FIREBASE_CONFIG.appId;
const firebaseDatabaseId = process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID?.trim() ?? '';
const receiptApiUrl = process.env.EXPO_PUBLIC_RECEIPT_API_URL?.trim() ?? '';
// Read strictly from local `.env` (never hardcode a Gemini API key in source control!)
const geminiApiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim() ?? '';
const geminiModel = process.env.EXPO_PUBLIC_GEMINI_MODEL?.trim() || 'gemini-helium';
const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() ?? '';
const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim() ?? '';

export const appConfig = {
  firebase: {
    apiKey: firebaseApiKey,
    authDomain: firebaseAuthDomain,
    projectId: firebaseProjectId,
    storageBucket: firebaseStorageBucket,
    messagingSenderId: firebaseMessagingSenderId,
    appId: firebaseAppId,
  },
  firebaseDatabaseId,
  receiptApiUrl,
  geminiApiKey,
  geminiModel,
  googleAuth: {
    webClientId: googleWebClientId,
    iosClientId: googleIosClientId,
    androidClientId: googleAndroidClientId,
    isMobileConfigured: Boolean(googleWebClientId || googleIosClientId || googleAndroidClientId),
  },
  isFirebaseConfigured:
    firebaseApiKey.length > 0 &&
    firebaseProjectId.length > 0 &&
    firebaseAppId.length > 0,
  isGeminiConfigured: geminiApiKey.length > 0,
} as const;
