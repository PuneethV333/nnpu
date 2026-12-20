/**
 * One place to turn a thrown axios/zod/Error value into text an admin can act
 * on. NestJS validation failures arrive as `message: string[]`, so a plain
 * `err.response.data.message` rendered in an Alert prints "[object Object]"
 * or a comma-run for those.
 */
export const errorMessage = (
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string => {
  const message = (err as { response?: { data?: { message?: unknown } } })
    ?.response?.data?.message;

  if (Array.isArray(message)) return message.join('\n');
  if (typeof message === 'string' && message) return message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
};

/** HTTP status on an axios-style error, or null when there is no response. */
export const errorStatus = (err: unknown): number | null => {
  const status = (err as { response?: { status?: unknown } })?.response
    ?.status;
  return typeof status === 'number' ? status : null;
};

/**
 * User-facing message for writes. Server 400/409 messages are authoritative and
 * pass through verbatim; only the generic transport failures are rewritten.
 * 403 is a permissions answer, and 429/503 are explicitly retryable — none of
 * them should read like the session died.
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
  return errorMessage(err, fallback);
};
