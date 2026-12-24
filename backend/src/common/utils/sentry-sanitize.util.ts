/**
 * PII / secret scrubbing shared by Sentry error capture paths.
 *
 * The same list used to be duplicated (and slightly different) in
 * `SentryService` and `AllExceptionsFilter`. Keys are normalised by dropping
 * case and non-alphanumeric characters so `accessToken`, `access_token`,
 * `access-token` and `ACCESSTOKEN` all match the same entry.
 */

const SENSITIVE_KEYS = new Set([
  'authorization',
  'proxyauthorization',
  'cookie',
  'setcookie',
  'password',
  'oldpassword',
  'newpassword',
  'currentpassword',
  'refreshtoken',
  'accesstoken',
  'authtoken',
  'idtoken',
  'sessiontoken',
  'token',
  'secret',
  'apikey',
  'xapikey',
  'xauthtoken',
  'credential',
  'credentials',
  'authid',
]);

export const REDACTED = '[Filtered]';

const normalizeKey = (key: string): string =>
  key.toLowerCase().replace(/[^a-z0-9]/g, '');

export const isSensitiveKey = (key: string): boolean =>
  SENSITIVE_KEYS.has(normalizeKey(key));

export const sanitizeHeaders = (
  headers: Record<string, string> | undefined,
): Record<string, string> => {
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers ?? {})) {
    sanitized[key] = isSensitiveKey(key) ? REDACTED : value;
  }
  return sanitized;
};

const sanitizeQueryString = (query: string): string =>
  query
    .split('&')
    .map((pair) => {
      const separator = pair.indexOf('=');
      if (separator === -1) return pair;
      const rawKey = pair.slice(0, separator);
      const key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
      return isSensitiveKey(key) ? `${rawKey}=${REDACTED}` : pair;
    })
    .join('&');

/** Redacts sensitive query parameters from a URL/query string. */
export const sanitizeUrl = (url: string): string => {
  const queryStart = url.indexOf('?');
  if (queryStart === -1) return url;
  const hashStart = url.indexOf('#', queryStart);
  const query =
    hashStart === -1
      ? url.slice(queryStart + 1)
      : url.slice(queryStart + 1, hashStart);
  const fragment = hashStart === -1 ? '' : url.slice(hashStart);
  return `${url.slice(0, queryStart)}?${sanitizeQueryString(query)}${fragment}`;
};

/** Scrubs a Sentry `query_string` value in any of its supported shapes. */
export const sanitizeQueryValue = (value: unknown): unknown => {
  if (typeof value === 'string') return sanitizeQueryString(value);
  if (Array.isArray(value)) {
    return value.map((entry) => {
      if (Array.isArray(entry)) {
        const tuple = entry as unknown[];
        if (tuple.length > 0) {
          const key = tuple[0];
          const nested = tuple[1];
          return [
            key,
            isSensitiveKey(String(key)) ? REDACTED : sanitizeValue(nested),
          ];
        }
      }
      return sanitizeValue(entry);
    });
  }
  return sanitizeValue(value);
};

/**
 * Recursively clones plain objects/arrays, replacing values under sensitive
 * keys with `[Filtered]`. Handles cycles and avoids mangling primitive values.
 */
export const sanitizeValue = (
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
): unknown => {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen));
  }
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value;
  if (seen.has(value)) return '[Circular]';

  seen.add(value);
  const sanitized: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(
    value as Record<string, unknown>,
  )) {
    sanitized[key] = isSensitiveKey(key)
      ? REDACTED
      : sanitizeValue(nested, seen);
  }
  return sanitized;
};
