const firebaseApiKey = process.env.EXPO_PUBLIC_FIREBASE_API_KEY?.trim() ?? '';
const firebaseAuthDomain = process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? '';
const firebaseProjectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? '';
const firebaseStorageBucket = process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ?? '';
const firebaseMessagingSenderId =
  process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '';
const firebaseAppId = process.env.EXPO_PUBLIC_FIREBASE_APP_ID?.trim() ?? '';
const firebaseDatabaseId = process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID?.trim() ?? '';
const receiptApiUrl = process.env.EXPO_PUBLIC_RECEIPT_API_URL?.trim() ?? '';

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
  isFirebaseConfigured:
    firebaseApiKey.length > 0 &&
    firebaseProjectId.length > 0 &&
    firebaseAppId.length > 0,
} as const;
