import type { SetupHoliday } from '@/types/yearSetup';

export const defaultFixedHolidays = (year: number): SetupHoliday[] => [
  { date: `${year}-01-26`, label: 'Republic Day' },
  { date: `${year}-08-15`, label: 'Independence Day' },
  { date: `${year}-10-02`, label: 'Gandhi Jayanti' },
];
