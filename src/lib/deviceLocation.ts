import { Platform } from 'react-native';
import * as Location from 'expo-location';

export interface CapturedLocation {
  latitude: number;
  longitude: number;
  label: string;
}

/**
 * Captures the user's current foreground GPS position (never requests background access).
 * Falls back cleanly with descriptive errors on permission denial or unsupported environments.
 */
export async function captureCurrentDeviceLocation(): Promise<CapturedLocation> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      throw new Error(
        'Browser geolocation is not available. You can still share an area label manually.',
      );
    }
    return new Promise<CapturedLocation>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          resolve({
            latitude,
            longitude,
            label: `Current GPS (${latitude.toFixed(3)}, ${longitude.toFixed(3)})`,
          });
        },
        (err) => {
          reject(
            new Error(
              err.code === err.PERMISSION_DENIED
                ? 'Location permission was denied. You can still share an area label manually.'
                : 'Could not read GPS location. Please try again or enter an area label manually.',
            ),
          );
        },
        { enableHighAccuracy: false, timeout: 10000 },
      );
    });
  }

  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error(
      'Location permission was denied. You can still share an area label manually.',
    );
  }

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  const { latitude, longitude } = position.coords;

  let label = 'Current GPS location';
  try {
    const places = await Location.reverseGeocodeAsync({ latitude, longitude });
    const first = places[0];
    if (first) {
      const parts = [first.name || first.street, first.district || first.city]
        .map((p) => p?.trim())
        .filter((p): p is string => Boolean(p));
      if (parts.length > 0) {
        label = parts.join(', ').slice(0, 120);
      }
    }
  } catch {
    // Keep default fallback label if reverse geocoding fails offline
  }

  return { latitude, longitude, label };
}
