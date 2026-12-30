/**
 * Inventory timestamps are stored as instants, but staff think in the school's
 * IST calendar. A history "from 2026-12-01 to 2026-12-01" means the whole IST
 * day, which starts at 18:30 UTC on 2026-11-30 — converting through local
 * server time would shift the edge by five and a half hours.
 */
export const INVENTORY_TIME_ZONE = 'Asia/Kolkata';

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The UTC instant at which an IST calendar date begins. */
export const istDateStart = (date: string): Date =>
  new Date(`${date}T00:00:00.000+05:30`);

/** Exclusive UTC instant for the end of an IST calendar day. */
export const istDateEndExclusive = (date: string): Date =>
  new Date(istDateStart(date).getTime() + DAY_MS);

/** Current IST calendar date rendered as YYYY-MM-DD. */
export const inventoryToday = (now: Date = new Date()): string => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INVENTORY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
};

export const IST_OFFSET = IST_OFFSET_MS;
