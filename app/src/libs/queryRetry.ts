import { errorStatus } from './errorMessage';

/**
 * TanStack Query retry policy for the admin timetable/calendar reads.
 *
 * 429 and 503 are transient (throttling or a cold server waking up), so they
 * get a few backed-off attempts. Other 4xx responses are definitive and must
 * not be retried — in particular a 403 is an authorization answer, not a blip.
 */
export const retryTransient = (failureCount: number, error: unknown): boolean => {
  const status = errorStatus(error);

  if (status === 429 || status === 503) return failureCount < 3;
  if (status !== null && status >= 400 && status < 500) return false;
  return failureCount < 1;
};
