const flattenMessages = (value: unknown): string[] => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  if (Array.isArray(value)) return value.flatMap(flattenMessages);
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(flattenMessages);
  }
  return [];
};

/**
 * Class-validator emits one message per invalid array item, e.g. a 100-student
 * attendance batch with 97 unmarked entries returns 97 near-identical
 * sentences. Collapse the array index (`entries.12.status` → `entries.*.status`),
 * dedupe, and cap the result so validation failures stay readable.
 */
const summarizeMessages = (message: unknown): string | null => {
  const messages = flattenMessages(message);
  if (messages.length === 0) return null;

  const collapsed = [
    ...new Set(messages.map((m) => m.replace(/\.\d+(?=\.)/g, '.*'))),
  ];
  if (collapsed.length <= 3) return collapsed.join(' ');
  return `${collapsed.slice(0, 3).join(' ')} (+${collapsed.length - 3} more)`;
};

/**
 * One place to turn a thrown axios/zod/Error value into text a person can act
 * on. Mirrors app/src/libs/errorMessage.ts.
 *
 * NestJS validation failures arrive as `message: string[]`, so rendering
 * `response.data.message` directly prints "[object Object]" for those.
 */
export const errorMessage = (
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string => {
  const message = (err as { response?: { data?: { message?: unknown } } })
    ?.response?.data?.message;

  const summary = summarizeMessages(message);
  if (summary) return summary;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
};
