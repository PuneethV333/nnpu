import type { Stream } from '@/generated/prisma';

export interface SetupHolidayView {
  date: string;
  label: string;
}

export interface SetupSectionSummary {
  id: string;
  name: string;
  session: string;
  className: string;
  stream: Stream | null;
  subjectCount: number;
  slotCount: number;
  copiedSubjects?: number;
  copiedTeachers?: number;
}

export interface SetupYearResult {
  academicYear: {
    id: string;
    label: string;
    startDate: string;
    endDate: string;
    created: boolean;
  };
  calendar: {
    year: number;
    created: number;
    existing: number;
    daysInYear: number;
    holidaysApplied: SetupHolidayView[];
  };
  createdSections: SetupSectionSummary[];
  existingSections: SetupSectionSummary[];
  allSectionsForYear: SetupSectionSummary[];
}
