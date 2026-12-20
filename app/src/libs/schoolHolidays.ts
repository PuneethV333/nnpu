import type { SetupHoliday } from '../types/yearSetup';

/**
 * Default fixed Indian national holidays pre-filled during New Year Setup.
 * Matches `defaultFixedHolidaysForYear` on the backend; admins can edit,
 * remove, or add holidays in Step 1 before submitting.
 */
export const defaultFixedHolidays = (year: number): SetupHoliday[] => [
  { date: `${year}-01-26`, label: 'Republic Day' },
  { date: `${year}-08-15`, label: 'Independence Day' },
  { date: `${year}-10-02`, label: 'Gandhi Jayanti' },
];
