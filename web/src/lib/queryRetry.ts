/** HTTP status on an axios-style error, or null when there is no response. */
export const errorStatus = (err: unknown): number | null => {
  const status = (err as { response?: { status?: unknown } })?.response
    ?.status;
  return typeof status === 'number' ? status : null;
};

/**
 * User-facing message for writes. Server 400/409 messages pass through;
 * transport failures are rewritten.
 */
export const friendlyErrorMessage = (
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string => {
  const status = errorStatus(err);
  if (status === 403) {
    return 'You do not have permission to do this.';
  }
  if (status === 429) {
    return 'Too many requests right now. Please wait a moment and try again.';
  }
  if (status === 503) {
    return 'The server is waking up or temporarily unavailable. Please try again in a moment.';
  }
  const message = (err as { response?: { data?: { message?: unknown } } })
    ?.response?.data?.message;
  if (Array.isArray(message)) return message.join(' ');
  if (typeof message === 'string' && message) return message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
};

/**
 * TanStack Query retry policy for admin timetable/calendar reads.
 * 429 and 503 are transient; other 4xx are definitive.
 */
export const retryTransient = (
  failureCount: number,
  error: unknown,
): boolean => {
  const status = errorStatus(error);
  if (status === 429 || status === 503) return failureCount < 3;
  if (status !== null && status >= 400 && status < 500) return false;
  return failureCount < 1;
};
