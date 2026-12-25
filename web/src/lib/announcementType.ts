import type { AnnouncementType } from '@/types/announcement';

/**
 * Display copy for the announcement enum, from
 * `app/components/announcements/announcementMeta.ts`.
 *
 * The enum values are storage names (`TimetableUpdate`), and the app shows
 * short words instead. The colours are categorical badges, drawn from the same
 * set as the day-type chips so a "Holiday" announcement is the same amber as a
 * holiday on the calendar.
 */
export const ANNOUNCEMENT_TYPE_COPY: Record<
  AnnouncementType,
  { label: string; color: string }
> = {
  Holiday: { label: 'Holiday', color: '#D97706' },
  TimetableUpdate: { label: 'Timetable', color: '#2563EB' },
  ResultUpdate: { label: 'Results', color: '#16A34A' },
  Normal: { label: 'Announcement', color: '#6B7280' },
  Exam: { label: 'Exam', color: '#DC2626' },
};

export const ANNOUNCEMENT_TYPE_ORDER: AnnouncementType[] = [
  'Normal',
  'Exam',
  'Holiday',
  'TimetableUpdate',
  'ResultUpdate',
];

export const AUDIENCE_COPY: Record<
  'Global' | 'School' | 'Section',
  { label: string; hint: string }
> = {
  Global: { label: 'Everyone', hint: 'Visible to every college.' },
  School: {
    label: 'My college',
    hint: 'Visible to everyone in your college.',
  },
  Section: {
    label: 'One section',
    hint: 'Visible only to students and teachers of a single section.',
  },
};

export const AUDIENCE_ORDER: ('School' | 'Section' | 'Global')[] = [
  'School',
  'Section',
  'Global',
];
