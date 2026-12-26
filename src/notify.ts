import { Platform } from 'react-native';

let handlerConfigured = false;
let permissionRequested = false;

async function loadNotificationsModule() {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

export async function ensurePhoneNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const Notifications = await loadNotificationsModule();
  if (!Notifications) return false;

  if (!handlerConfigured) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('ealp-alerts', {
        name: 'EAlp Bildirimleri',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') return true;
    if (permissionRequested) return false;
    permissionRequested = true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

export async function sendLocalPhoneNotification(title: string, body: string): Promise<void> {
  if (Platform.OS === 'web') return;
  const Notifications = await loadNotificationsModule();
  if (!Notifications) return;

  try {
    const allowed = await ensurePhoneNotificationPermission();
    if (!allowed) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
      },
      trigger: null,
    });
  } catch {
    // Sessizce yoksay (izin reddedilmiş veya emülatör/platform desteği yoksa uygulama çökmesin)
  }
}
