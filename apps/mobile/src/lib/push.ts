import type { PushTokenInput } from '@druk/shared';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { notificationTarget } from './notifications';
import { api, beforeSignOut, withRefresh } from './session';

type NotificationsModule = typeof import('expo-notifications');
type NotificationResponse = import('expo-notifications').NotificationResponse;
type Target = NonNullable<ReturnType<typeof notificationTarget>>;

const TOKEN_KEY = 'push-token';

/** expo-notifications, or null in a build without its native module (older development client): push is then simply off. */
function loadNotifications(): NotificationsModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as NotificationsModule;
    return typeof mod?.getPermissionsAsync === 'function' ? mod : null;
  } catch {
    return null;
  }
}

const Notifications = loadNotifications();

/** Pushes that arrive while the app is open show as a banner, quietly. */
export function configurePush(): void {
  Notifications?.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/**
 * Asks once for permission, then registers this device's Expo push token with the signed-in account.
 * Returns the token, or null (simulator, refused, no native module, or offline: tried again next start).
 */
export async function registerForPush(): Promise<string | null> {
  if (!Notifications) return null;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Bookings', importance: Notifications.AndroidImportance.DEFAULT });
    }
    const current = await Notifications.getPermissionsAsync();
    let status = current.status;
    if (status !== 'granted' && current.canAskAgain) ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: expoToken } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const body: PushTokenInput = { expoToken, platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' };
    const { response } = await withRefresh(() => api.POST('/api/v1/users/me/push-token', { body }));
    if (!response.ok) return null;
    await SecureStore.setItemAsync(TOKEN_KEY, expoToken);
    return expoToken;
  } catch {
    return null;
  }
}

/** On sign-out: this device stops getting the account's pushes. */
export async function unregisterPush(): Promise<void> {
  const expoToken = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!expoToken) return;
  await api.DELETE('/api/v1/users/me/push-token', { body: { expoToken } }).catch(() => undefined);
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
beforeSignOut(unregisterPush);

/** Where a tapped push should open (same rules as the Notifications tab). */
export function pushTarget(data: unknown): Target | null {
  if (!data || typeof data !== 'object') return null;
  const strings = Object.fromEntries(Object.entries(data).filter((e): e is [string, string] => typeof e[1] === 'string'));
  return notificationTarget(strings);
}

/**
 * Opens the screen a tapped push points to (also when the tap started the app), and calls onReceive for pushes
 * that arrive while open (to refresh the unread badge). Returns the unsubscribe function.
 */
export function listenForPush(open: (target: Target) => void, onReceive: () => void): () => void {
  if (!Notifications) return () => undefined;
  const openFrom = (r: NotificationResponse | null) => {
    const target = r ? pushTarget(r.notification.request.content.data) : null;
    if (target) open(target);
  };
  void Notifications.getLastNotificationResponseAsync()
    .then((r) => {
      openFrom(r);
      if (r) void Notifications.clearLastNotificationResponseAsync?.();
    })
    .catch(() => undefined);
  const tapped = Notifications.addNotificationResponseReceivedListener(openFrom);
  const received = Notifications.addNotificationReceivedListener(onReceive);
  return () => {
    tapped.remove();
    received.remove();
  };
}
