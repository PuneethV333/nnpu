/**
 * Sentry error & performance monitoring for the NNPU React Native (Expo) app.
 *
 * Notes:
 * - `@sentry/react-native@~8.28.1` ships Expo support natively
 *   (`withSentry` plugin, `expoRouterIntegration`, `expoContextIntegration`,
 *   `expoConstantsIntegration`), so this module and `app.json` use it directly.
 * - Native crash capture requires a dev-client build:
 *   `npx expo prebuild --clean` then `npx expo run:android`/`run:ios`.
 *   Without that, only JavaScript errors are captured.
 * - The DSN must be set per environment (dev/staging/prod) in `app.json`
 *   `extra` (or via `EXPO_PUBLIC_SENTRY_DSN`). Never commit a real DSN.
 */

import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

type Extra = Record<string, unknown>;

type ExpoConfigExtra = {
  extra?: Extra;
  version?: string;
} | null;

const expoConfig = Constants.expoConfig as ExpoConfigExtra;
const extra: Extra = (expoConfig?.extra ?? {}) as Extra;

/** DSN for the current environment. Empty/absent means Sentry is disabled. */
function resolveDsn(): string | undefined {
  const dsn = extra.SENTRY_DSN;
  return typeof dsn === 'string' && dsn.length > 0 ? dsn : undefined;
}

function resolveEnvironment(): string {
  const env = extra.SENTRY_ENVIRONMENT;
  if (typeof env === 'string' && env.length > 0) return env;
  return __DEV__ ? 'development' : 'production';
}

function resolveRelease(): string | undefined {
  const release = extra.SENTRY_RELEASE;
  if (typeof release === 'string' && release.length > 0) return release;
  const version = expoConfig?.version;
  return typeof version === 'string' ? version : undefined;
}

/**
 * Field names that always hold PII/secrets and must never leave the device.
 * Keys are normalised by dropping case and non-alphanumeric characters, so
 * camelCase, snake_case and kebab-case variants all match the same entry.
 */
const PII_KEYS = new Set([
  'password',
  'oldpassword',
  'newpassword',
  'currentpassword',
  'accesstoken',
  'refreshtoken',
  'authtoken',
  'idtoken',
  'sessiontoken',
  'token',
  'secret',
  'apikey',
  'credential',
  'credentials',
  'authid',
  'authorization',
  'cookie',
  'setcookie',
]);

const isPiiKey = (key: string): boolean =>
  PII_KEYS.has(key.toLowerCase().replace(/[^a-z0-9]/g, ''));

/**
 * Recursively strip PII from an arbitrary JSON value. Object keys matching
 * `PII_KEYS` are replaced with `[Filtered]`. Arrays and scalars pass through.
 */
function scrubPii(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) return value.map((item) => scrubPii(item, seen));
  if (typeof value === 'object') {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      cleaned[key] = isPiiKey(key) ? '[Filtered]' : scrubPii(val, seen);
    }
    return cleaned;
  }
  return value;
}

let initialized = false;

/**
 * Initialize Sentry once. Safe to call from multiple modules; subsequent calls
 * are no-ops. Without a DSN the SDK is disabled (events are dropped locally).
 */
function initSentry(): void {
  if (initialized) return;
  initialized = true;

  const dsn = resolveDsn();
  if (!dsn) {
    return;
  }

  try {
    Sentry.init({
      dsn,
      environment: resolveEnvironment(),
      release: resolveRelease(),
      // Initialize the native SDK from JS (the Expo plugin defaults to not
      // calling RNSentrySDK.init from MainApplication). Native start-up init
      // reads sentry.options.json and throws if that asset was not packaged
      // or had no DSN, crashing the app before React Native loads. JS init
      // sends the full options (including this DSN) and handles rejection.
      // Explicit `true` also prevents the SDK from skipping native init just
      // because the options file was inlined as `__SENTRY_OPTIONS__`.
      autoInitializeNativeSdk: true,
      enableAutoSessionTracking: true,
      sendDefaultPii: false,
      // Capture uncaught JS errors and unhandled promise rejections.
      integrations: [
        Sentry.reactNativeErrorHandlersIntegration({
          onerror: true,
          onunhandledrejection: true,
          patchGlobalPromise: true,
        }),
        Sentry.reactNativeTracingIntegration(),
        Sentry.expoRouterIntegration(),
        Sentry.expoContextIntegration(),
        Sentry.expoConstantsIntegration(),
        Sentry.deviceContextIntegration(),
        Sentry.breadcrumbsIntegration(),
      ],
      beforeSend: (event) => {
        if (event.extra) {
          event.extra = scrubPii(event.extra) as Record<string, unknown>;
        }
        if (event.contexts) {
          event.contexts = scrubPii(event.contexts) as unknown as NonNullable<typeof event.contexts>;
        }
        if (event.tags) {
          event.tags = scrubPii(event.tags) as unknown as NonNullable<typeof event.tags>;
        }
        const request = (event as unknown as { request?: Record<string, unknown> }).request;
        if (request) {
          (event as unknown as { request?: Record<string, unknown> }).request =
            scrubPii(request) as Record<string, unknown>;
        }
        if (event.breadcrumbs) {
          event.breadcrumbs = event.breadcrumbs.map((breadcrumb) => ({
            ...breadcrumb,
            data: breadcrumb.data
              ? (scrubPii(breadcrumb.data) as Record<string, unknown>)
              : breadcrumb.data,
          }));
        }
        // Never transmit authId/email/tokens via the user context.
        if (event.user) {
          const user = event.user as Record<string, unknown>;
          const { authId, email, ...rest } = user;
          event.user = scrubPii(rest) as Sentry.User;
        }
        return event;
      },
    });
  } catch (error) {
    // Monitoring must never prevent the app from opening.
    console.warn('[sentry] initialisation failed', error);
  }
}

// Re-export the whole Sentry SDK so consumers can do
// `import * as Sentry from '$/sentry/sentry'` and call addBreadcrumb /
// captureException / initSentry etc. directly, plus our initSentry wrapper.
export * from '@sentry/react-native';
export { initSentry };
