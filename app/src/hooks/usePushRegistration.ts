import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useAuth } from './useAuth';
import { useRegisterDevice } from './useNotifications';
import { pushConfig } from '$/config/env';
import { getNotifications } from '$/config/notificationsModule';
import {
  ensureAndroidChannel,
  resolvePermission,
} from '$/config/notifications';

const PUSH_TYPES = [
  'BookIssued',
  'BookDueSoon',
  'BookOverdue',
  'BookReservationReady',
  'LibraryFineAdded',
  'InventoryLowStock',
  'InventoryWriteOffRequested',
  'InventoryWriteOffDecided',
  'InventoryFineAdded',
] as const;

type PushType = (typeof PUSH_TYPES)[number];

const isPushType = (value: string): value is PushType =>
  (PUSH_TYPES as readonly string[]).includes(value);

const pickString = (value: unknown): string =>
  typeof value === 'string' && value.trim() ? value.trim() : '';

type PushPayload = {
  data: Record<string, unknown> | undefined;
  canManageLibrary: boolean;
  canManageInventory: boolean;
  isStudent?: boolean;
  isLabInCharge?: boolean;
};

/**
 * Maps a push payload onto a route using only the explicit `NotificationType`
 * the backend places in FCM `data.type`. Unknown or missing types fall back to
 * the notification list; known library types fall back to the Library home
 * when their required id is missing.
 */
export const resolvePushRoute = ({
  data,
  canManageLibrary,
  canManageInventory,
  isStudent,
  isLabInCharge,
}: PushPayload): Href => {
  const type = pickString(data?.type);
  if (!isPushType(type)) return '/notification';

  if (type === 'InventoryLowStock') {
    return canManageInventory ? '/inventory' : '/notification';
  }

  if (type === 'InventoryWriteOffRequested') {
    return canManageInventory ? '/inventory-write-off-requests' : '/notification';
  }

  if (type === 'InventoryWriteOffDecided') {
    if (canManageInventory) return '/inventory-write-off-requests';
    return isLabInCharge ? '/my-labs' : '/notification';
  }

  if (type === 'InventoryFineAdded') {
    if (isStudent === false) return '/notification';
    const fineId = pickString(data?.inventoryFineId);
    return fineId
      ? { pathname: '/inventory-my-fines', params: { fineId } }
      : '/inventory-my-fines';
  }

  if (type === 'BookReservationReady') {
    const reservationId = pickString(data?.reservationId);
    if (!reservationId) return '/library';
    return {
      pathname: '/library-reservations',
      params: { reservationId },
    };
  }

  if (type === 'LibraryFineAdded') {
    const loanId = pickString(data?.loanId);
    if (!loanId) return '/library';
    return {
      pathname: '/library-fines',
      params: { loanId },
    };
  }

  // BookIssued / BookDueSoon / BookOverdue all open the loan identified by
  // `loanId`. Staff land on the desk loan list (which highlights the loan);
  // borrowers land on their own books.
  const loanId = pickString(data?.loanId);
  if (!loanId) return '/library';
  return canManageLibrary
    ? { pathname: '/library-desk-loans', params: { loanId } }
    : { pathname: '/library-my-books', params: { loanId } };
};

/**
 * Registers this device's NATIVE push token with the backend.
 *
 * Deliberately `getDevicePushTokenAsync()` (FCM/APNs token) and NOT
 * `getExpoPushTokenAsync()` — the backend sends via `firebase-admin`
 * (`FirebaseService.sendPush`), which needs a raw FCM token. Expo's push
 * service is a separate relay this project does not use.
 *
 * Requires a development build with Firebase native config; it does not work
 * in Expo Go, and `google-services.json` is gitignored (see .env.example).
 */
export const usePushRegistration = () => {
  // null in Expo Go, where expo-notifications cannot even be imported.
  const Notifications = getNotifications();
  const { isAuthenticated, role, user } = useAuth();
  const { mutate: registerDevice } = useRegisterDevice();
  const router = useRouter();

  const canManageLibrary =
    role === 'Teacher' && user?.isLibrarian === true;
  const canManageInventory =
    role === 'Admin' ||
    (role === 'Teacher' && user?.isAccountant === true);
  const isStudent = role === 'Student';
  const isLabInCharge =
    role === 'Teacher' && user?.isInCharge === true;

  // Guards against a second in-flight registration while one is still running
  // (React 18 strict mode double-invokes effects in dev).
  const registering = useRef(false);

  const register = useCallback(async () => {
    if (!Notifications) {
      console.info('[push] unavailable in Expo Go — use a development build');
      return;
    }

    if (!pushConfig.enabled) {
      console.info('[push] disabled via EXPO_PUBLIC_PUSH_ENABLED=false');
      return;
    }

    if (!pushConfig.projectId) {
      console.warn(
        '[push] EXPO_PUBLIC_FIREBASE_PROJECT_ID is not set — skipping registration.',
      );
      return;
    }

    if (registering.current) return;
    registering.current = true;

    try {
      await ensureAndroidChannel();

      const permission = await resolvePermission();
      if (permission !== 'granted') {
        console.info(`[push] permission not granted (${permission})`);
        return;
      }

      // Throws on Android emulators and iOS simulators, which have no push
      // transport. Not an error worth surfacing to the user.
      const token = await Notifications.getDevicePushTokenAsync();
      if (!token.data) {
        console.warn('[push] device returned an empty token');
        return;
      }

      registerDevice({
        token: token.data,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
      });
    } catch (err) {
      console.warn('[push] registration failed', err);
    } finally {
      registering.current = false;
    }
  }, [Notifications, registerDevice]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void register();
  }, [isAuthenticated, register]);

  // A cold start can surface the same tap through both the response listener
  // and `getLastNotificationResponseAsync`, so remember what has been handled.
  const handledResponseKeys = useRef<Set<string>>(new Set());

  const handleResponse = useCallback(
    (response: import('expo-notifications').NotificationResponse) => {
      const request = response.notification.request;
      const key =
        request.identifier ||
        `${response.notification.date}:${request.content.title ?? ''}`;
      if (handledResponseKeys.current.has(key)) return;
      handledResponseKeys.current.add(key);

      router.push(
        resolvePushRoute({
          data: request.content.data,
          canManageLibrary,
          canManageInventory,
          isStudent,
          isLabInCharge,
        }),
      );
    },
    [router, canManageLibrary, canManageInventory, isStudent, isLabInCharge],
  );

  // Tap while the app is running (foreground or backgrounded). Scoped to this
  // hook so the listener is torn down with it.
  useEffect(() => {
    if (!isAuthenticated || !Notifications) return;

    const subscription = Notifications.addNotificationResponseReceivedListener(
      handleResponse,
    );

    return () => subscription.remove();
  }, [Notifications, isAuthenticated, handleResponse]);

  // Cold start: the app was launched by tapping a notification. Runs once auth
  // has restored so the role-dependent routing decision is available.
  useEffect(() => {
    if (!isAuthenticated || !Notifications) return;

    let cancelled = false;

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!cancelled && response) handleResponse(response);
      })
      .catch((err) => {
        console.warn('[push] failed to read last notification response', err);
      });

    return () => {
      cancelled = true;
    };
  }, [Notifications, isAuthenticated, handleResponse]);
};
