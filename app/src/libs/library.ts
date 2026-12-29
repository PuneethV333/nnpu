/**
 * Library formatting helpers.
 *
 * Library money is WHOLE RUPEES (fees use paise), so this is deliberately
 * separate from `formatMoney`.
 */
export const formatRupees = (amount: number): string =>
  `₹${Math.round(amount).toLocaleString('en-IN')}`;

/**
 * Formats a `@db.Date` value from the API without passing it through a local
 * Date: the backend serialises it as UTC-midnight ISO text, and formatting
 * that in a timezone west of UTC would show the previous day.
 */
export const formatCalendarDate = (value: string | null | undefined): string => {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  return `${day} ${months[month - 1] ?? String(month)} ${year}`;
};

export const calendarDateKey = (value: string | null | undefined): string => {
  if (!value) return '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return match ? match[1] : value;
};

const IST = 'Asia/Kolkata';

/** A timestamp (issuedAt, expiresAt, settledAt) in Asia/Kolkata. */
export const formatIstDateTime = (value: Date | string | null): string => {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
};

export const istDateKey = (date: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

/** Parses a whole-rupee input; null for non-integers / below `min`. */
export const parseWholeRupees = (text: string, min: 0 | 1 = 0): number | null => {
  const cleaned = text.replace(/,/g, '').trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isSafeInteger(value) || value < min) return null;
  return value;
};

export const copyStatusTone = (status: string): string => {
  switch (status) {
    case 'Available':
      return '#16A34A';
    case 'Issued':
      return '#2563EB';
    case 'OnHold':
    case 'Damaged':
      return '#D97706';
    case 'Lost':
      return '#DC2626';
    case 'Withdrawn':
      return '#6B7280';
    default:
      return '#6B7280';
  }
};

export const reservationStatusTone = (status: string): string => {
  switch (status) {
    case 'Ready':
      return '#16A34A';
    case 'Waiting':
      return '#D97706';
    case 'Fulfilled':
      return '#2563EB';
    default:
      return '#6B7280';
  }
};

export const fineStatusTone = (status: string): string => {
  switch (status) {
    case 'Pending':
      return '#D97706';
    case 'Paid':
      return '#16A34A';
    case 'Waived':
      return '#2563EB';
    default:
      return '#6B7280';
  }
};
