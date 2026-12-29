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

const LIBRARY_PUSH_TYPES = [
  'BookIssued',
  'BookDueSoon',
  'BookOverdue',
  'BookReservationReady',
  'LibraryFineAdded',
] as const;

type LibraryPushType = (typeof LIBRARY_PUSH_TYPES)[number];

const isLibraryPushType = (value: string): value is LibraryPushType =>
  (LIBRARY_PUSH_TYPES as readonly string[]).includes(value);

const pickString = (value: unknown): string =>
  typeof value === 'string' && value.trim() ? value.trim() : '';

type PushPayload = {
  title: string;
  body: string;
  data: Record<string, unknown> | undefined;
  canManageLibrary: boolean;
};

/**
 * The backend sends FCM `data` with only the ids (`loanId`,
 * `reservationId`/`bookId`) — it does not add a `type` field to the push
 * payload (the type lives on the in-app Notification row). So an explicit
 * `data.type` is honoured when present, and otherwise the type is inferred
 * from the payload keys and the notification title/body the backend sends.
 */
const inferLibraryType = (
  title: string,
  body: string,
  data: Record<string, unknown> | undefined,
): { kind: 'library'; type: LibraryPushType } | { kind: 'other' } => {
  const explicit = pickString(data?.type);
  if (explicit) {
    if (isLibraryPushType(explicit)) return { kind: 'library', type: explicit };
    return { kind: 'other' };
  }

  const lowerTitle = title.toLowerCase();
  const lowerBody = body.toLowerCase();

  if (
    pickString(data?.reservationId) ||
    lowerTitle.includes('ready for pickup') ||
    lowerTitle.includes('reservation') ||
    lowerBody.includes('held for you')
  ) {
    return { kind: 'library', type: 'BookReservationReady' };
  }
  if (lowerTitle.includes('fine') || lowerBody.includes('fine')) {
    return { kind: 'library', type: 'LibraryFineAdded' };
  }
  if (lowerTitle.includes('book issued')) {
    return { kind: 'library', type: 'BookIssued' };
  }
  if (lowerTitle.includes('book due')) {
    return { kind: 'library', type: 'BookDueSoon' };
  }
  if (lowerTitle.includes('book overdue')) {
    return { kind: 'library', type: 'BookOverdue' };
  }
  if (pickString(data?.loanId)) {
    // Loan-shaped payload without a title hint — treat as a loan update.
    return { kind: 'library', type: 'BookIssued' };
  }

  return { kind: 'other' };
};

/**
 * Maps a push payload onto a route. Library notifications fall back to the
 * Library home when their required id is missing; anything unrecognised keeps
 * the old behaviour of opening the notification list.
 */
export const resolvePushRoute = ({
  title,
  body,
  data,
  canManageLibrary,
}: PushPayload): Href => {
  const resolved = inferLibraryType(title, body, data);
  if (resolved.kind === 'other') return '/notification';

  if (resolved.type === 'BookReservationReady') {
    const reservationId = pickString(data?.reservationId);
    if (!reservationId) return '/library';
    return {
      pathname: '/library-reservations',
      params: { reservationId },
    };
  }

  if (resolved.type === 'LibraryFineAdded') {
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
    role === 'Admin' || (role === 'Teacher' && user?.isLibrarian === true);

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
          title: request.content.title ?? '',
          body: request.content.body ?? '',
          data: request.content.data,
          canManageLibrary,
        }),
      );
    },
    [router, canManageLibrary],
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
