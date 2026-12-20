import type { SecondLanguage, Stream, Week } from '@/generated/prisma';

export interface PeriodView {
  id: string;
  stream: Stream;
  order: number;
  /** Wall-clock time in HH:MM, never converted to the school timezone. */
  startTime: string;
  endTime: string;
  isBreak: boolean;
  label: string | null;
}

export interface EditorSlotView {
  id: string;
  day: Week;
  periodId: string;
  subjectId: string;
  subjectName: string;
  teacherId: string | null;
  teacherName: string | null;
  combinationId: string | null;
  combinationCode: string | null;
  language: SecondLanguage | null;
}

export interface EditorSubjectView {
  subjectId: string;
  name: string;
  hasPractical: boolean;
  teachers: { id: string; name: string | null }[];
}

export interface EditorCombinationView {
  id: string;
  code: string;
  name: string;
}

export interface SectionTimetableEditor {
  section: {
    id: string;
    name: string;
    session: string;
    className: string;
    stream: Stream;
  };
  periods: PeriodView[];
  slots: EditorSlotView[];
  subjects: EditorSubjectView[];
  combinations: EditorCombinationView[];
}
