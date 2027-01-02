import * as ImageManipulator from 'expo-image-manipulator';

const MAX_SAFE_BASE64_LEN = 380_000;

/**
 * Compresses an image URI into a bounded JPEG `data:image/jpeg;base64,...` URI (< ~380 KB)
 * so cross-device chore evidence and receipt photos sync directly via Cloud Firestore
 * even on the Firebase Spark Free tier (when Cloud Storage isn't enabled).
 */
export async function compressImageForCrossDevice(uri: string): Promise<string> {
  if (uri.startsWith('data:image/')) {
    return uri;
  }
  if (/^https?:\/\//i.test(uri)) {
    return uri;
  }

  try {
    const first = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 720 } }],
      {
        compress: 0.52,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      },
    );
    if (first.base64 && first.base64.length <= MAX_SAFE_BASE64_LEN) {
      return `data:image/jpeg;base64,${first.base64}`;
    }

    const smaller = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 480 } }],
      {
        compress: 0.38,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      },
    );
    if (smaller.base64 && smaller.base64.length <= 440_000) {
      return `data:image/jpeg;base64,${smaller.base64}`;
    }
    return uri;
  } catch {
    return uri;
  }
}
