import type { SecondLanguage } from '@/types/enrollment';
import type {
  EditorSlot,
  PeriodView,
  SectionTimetableEditor,
  TimetableSlotInput,
  WeekDay,
} from '@/types/timeTable';

export const DAY_ORDER: WeekDay[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

export const DAY_SHORT: Record<WeekDay, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
};

export const DAY_LABELS: Record<WeekDay, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
};

export const SECOND_LANGUAGES: SecondLanguage[] = [
  'Kannada',
  'Hindi',
  'Sanskrit',
];

export const MAX_SLOTS = 200;

export type OptionDraft = {
  subjectId: string;
  teacherId: string | null;
  combinationId: string | null;
  language: SecondLanguage | null;
};

export type DraftSlot = OptionDraft & {
  localId: string;
  day: WeekDay;
  periodId: string;
  /** Display fallbacks from the server payload when an id is no longer listed. */
  subjectLabel?: string;
  teacherLabel?: string | null;
  combinationLabel?: string | null;
};

export const cellKey = (day: WeekDay, periodId: string): string =>
  `${day}|${periodId}`;

export const fromEditor = (editor: SectionTimetableEditor): DraftSlot[] =>
  editor.slots.map((slot: EditorSlot) => ({
    localId: `server-${slot.id}`,
    day: slot.day,
    periodId: slot.periodId,
    subjectId: slot.subjectId,
    teacherId: slot.teacherId,
    combinationId: slot.combinationId,
    language: slot.language,
    subjectLabel: slot.subjectName,
    teacherLabel: slot.teacherName,
    combinationLabel: slot.combinationCode,
  }));

export const sortSlots = (
  slots: DraftSlot[],
  periods: PeriodView[],
): DraftSlot[] => {
  const periodOrder = new Map(periods.map((period) => [period.id, period.order]));
  return slots
    .map((slot, index) => ({ slot, index }))
    .sort((a, b) => {
      const dayDiff =
        DAY_ORDER.indexOf(a.slot.day) - DAY_ORDER.indexOf(b.slot.day);
      if (dayDiff !== 0) return dayDiff;
      const periodDiff =
        (periodOrder.get(a.slot.periodId) ?? 0) -
        (periodOrder.get(b.slot.periodId) ?? 0);
      if (periodDiff !== 0) return periodDiff;
      return a.index - b.index;
    })
    .map((entry) => entry.slot);
};

export const toInput = (slot: DraftSlot): TimetableSlotInput => ({
  day: slot.day,
  periodId: slot.periodId,
  subjectId: slot.subjectId,
  teacherId: slot.teacherId,
  combinationId: slot.combinationId,
  language: slot.language,
});

export const serializeSlots = (
  slots: DraftSlot[],
  periods: PeriodView[],
): string => JSON.stringify(sortSlots(slots, periods).map(toInput));

/**
 * Mirrors the backend's cell-overlap rule so an obviously impossible grid is
 * flagged immediately and blocked before a round trip. The server remains the
 * authority (teacher double-booking and cross-section clashes can only be
 * checked there).
 */
export const findCellConflicts = (
  slots: DraftSlot[],
  periods: PeriodView[],
): {
  count: number;
  message: string;
  keys: Set<string>;
  day: WeekDay;
} | null => {
  const groups = new Map<string, DraftSlot[]>();
  slots.forEach((slot) => {
    const key = cellKey(slot.day, slot.periodId);
    groups.set(key, [...(groups.get(key) ?? []), slot]);
  });

  const keys = new Set<string>();
  let firstMessage: string | null = null;
  let firstDay: WeekDay | null = null;

  for (const [key, group] of groups) {
    for (let a = 0; a < group.length; a++) {
      for (let b = a + 1; b < group.length; b++) {
        const left = group[a];
        const right = group[b];
        const combinationsOverlap =
          left.combinationId === null ||
          right.combinationId === null ||
          left.combinationId === right.combinationId;
        const languagesOverlap =
          left.language === null ||
          right.language === null ||
          left.language === right.language;

        if (combinationsOverlap && languagesOverlap) {
          keys.add(key);
          if (firstMessage === null) {
            const period = periods.find((p) => p.id === left.periodId);
            firstMessage = `${DAY_LABELS[left.day]} period ${period?.order ?? ''}: two options overlap in the same cell. Give each option a different combination or second language.`;
            firstDay = left.day;
          }
          break;
        }
      }
      if (keys.has(key)) break;
    }
  }

  if (keys.size === 0 || firstMessage === null || firstDay === null) {
    return null;
  }

  return {
    count: keys.size,
    message:
      keys.size > 1
        ? `${keys.size} cells have overlapping options. First: ${firstMessage}`
        : firstMessage,
    keys,
    day: firstDay,
  };
};

export const parseSlotIndexes = (message: string): number[] => {
  const found = new Set<number>();
  const pattern = /slots\[(\d+)\]/g;
  let match: RegExpExecArray | null = pattern.exec(message);
  while (match !== null) {
    const index = Number(match[1]);
    if (Number.isInteger(index)) found.add(index);
    match = pattern.exec(message);
  }
  return Array.from(found);
};
