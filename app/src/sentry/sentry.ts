/**
 * Sentry error & performance monitoring for the NNPU React Native (Expo) app.
 *
 * Notes:
 * - `@sentry/expo` could not be resolved from this environment's npm registry
 *   (404). `@sentry/react-native@8.41.0` ships Expo support natively
 *   (`withSentry` plugin, `expoRouterIntegration`, `expoContextIntegration`,
 *   `expoConstantsIntegration`), so this module and `app.json` use
 *   `@sentry/react-native` directly. When registry access is available, add
 *   `@sentry/expo` alongside it per the Sentry Expo setup docs.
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
 * Matches keys case-insensitively (password, accessToken, refreshToken,
 * authId, token, secret, apiKey, …).
 */
const PII_KEY = /^(password|accessToken|refreshToken|authId|token|secret|apiKey|apikey|credential)$/i;

/**
 * Recursively strip PII from an arbitrary JSON value. Object keys matching
 * `PII_KEY` are replaced with `[Filtered]`. Arrays and scalars pass through.
 */
function scrubPii(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) return value.map(scrubPii);
  if (typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      cleaned[key] = PII_KEY.test(key) ? '[Filtered]' : scrubPii(val);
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

  Sentry.init({
    dsn,
    environment: resolveEnvironment(),
    release: resolveRelease(),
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
      // Never transmit authId/email/tokens via the user context.
      if (event.user) {
        const user = event.user as Record<string, unknown>;
        const { authId, email, ...rest } = user;
        event.user = scrubPii(rest) as Sentry.User;
      }
      return event;
    },
  });
}

// Re-export the whole Sentry SDK so consumers can do
// `import * as Sentry from '$/sentry/sentry'` and call addBreadcrumb /
// captureException / initSentry etc. directly, plus our initSentry wrapper.
export * from '@sentry/react-native';
export { initSentry };
