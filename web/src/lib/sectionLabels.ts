/**
 * Display helpers for class/stream data encoded in `Section.session`.
 * Ported from app/src/libs/sectionLabels.ts.
 */
const STREAM_ORDER = ['Science', 'Commerce'];

export const sectionStreamValue = (
  session: string,
): 'Science' | 'Commerce' | null => {
  const prefix = session.split('-')[0]?.toUpperCase() ?? '';
  if (prefix === 'SCI') return 'Science';
  if (prefix === 'COM') return 'Commerce';
  return null;
};

export const sectionStreamLabel = (session: string): string =>
  sectionStreamValue(session) ?? 'General';

export const sectionSessionLabel = (session: string): string => {
  const match = /^(?:SCI|COM)-(.+)$/.exec(session);
  return match ? match[1] : session;
};

export const compareStreams = (a: string, b: string): number => {
  const ai = STREAM_ORDER.indexOf(a);
  const bi = STREAM_ORDER.indexOf(b);
  const rank = (i: number) => (i === -1 ? STREAM_ORDER.length : i);
  return rank(ai) - rank(bi) || a.localeCompare(b);
};

const ordinal = (value: string): string => {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return value;

  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${suffixes[(v - 20) % 10] ?? suffixes[v] ?? suffixes[0]}`;
};

export const sectionPuLabel = (className: string): string =>
  /PU/i.test(className) ? className : `${ordinal(className)} PU`;

export const comparePuYears = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { numeric: true });
