import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

let handlerConfigured = false;

export function configureNotificationHandler(): void {
  if (Platform.OS === 'web' || handlerConfigured) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestPushPermissionsAsync(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  configureNotificationHandler();
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('roommate-hub-alerts', {
        name: 'Roommate Hub Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 100, 200],
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export async function triggerLocalPushNotification(input: {
  title: string;
  body: string;
  data?: Record<string, string | number | boolean | null>;
}): Promise<void> {
  if (Platform.OS === 'web') {
    // Graceful no-op on web preview so web testing never crashes
    return;
  }
  configureNotificationHandler();
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: input.title,
        body: input.body,
        data: input.data ?? {},
        sound: true,
      },
      trigger: null,
    });
  } catch {
    // Ignore scheduling errors on unsupported emulators
  }
}
