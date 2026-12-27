import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useGetAllSections } from '@/src/hooks/useSections';
import {
  useGetSectionTimetableEditor,
  useReplaceSectionSlots,
} from '@/src/hooks/useTimeTable';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { AdminErrorState } from '@/components/ui/AdminGate';
import { EmptyState } from '@/components/ui/Feedback';
import { ChipRowSkeleton, SkeletonList } from '@/components/ui/skeletons';
import {
  Banner,
  FieldLabel,
  Pill,
  PillTabs,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { colors } from '@/constants/theme';
import type { Section } from '@/src/types/section';
import type {
  EditorCombination,
  EditorSubject,
  PeriodView,
  SecondLanguage,
  SectionTimetableEditor,
  TimetableSlotInput,
  WeekDay,
} from '@/src/types/timeTable';
import OptionFormSheet, { type OptionDraft } from './OptionFormSheet';

const DAY_ORDER: WeekDay[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

const DAY_SHORT: Record<WeekDay, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
};

const DAY_LABELS: Record<WeekDay, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
};

type DraftSlot = {
  localId: string;
  day: WeekDay;
  periodId: string;
  subjectId: string;
  teacherId: string | null;
  combinationId: string | null;
  language: SecondLanguage | null;
  /** Display fallbacks from the server payload when an id is no longer listed. */
  subjectLabel?: string;
  teacherLabel?: string | null;
  combinationLabel?: string | null;
};

type SheetTarget = {
  day: WeekDay;
  periodId: string;
  slot: DraftSlot | null;
};

const cellKey = (day: WeekDay, periodId: string) => `${day}|${periodId}`;

const fromEditor = (editor: SectionTimetableEditor): DraftSlot[] =>
  editor.slots.map((slot) => ({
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

const sortSlots = (slots: DraftSlot[], periods: PeriodView[]): DraftSlot[] => {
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

const toInput = (slot: DraftSlot): TimetableSlotInput => ({
  day: slot.day,
  periodId: slot.periodId,
  subjectId: slot.subjectId,
  teacherId: slot.teacherId,
  combinationId: slot.combinationId,
  language: slot.language,
});

const serializeSlots = (
  slots: DraftSlot[],
  periods: PeriodView[],
): string => JSON.stringify(sortSlots(slots, periods).map(toInput));

const MAX_SLOTS = 200;

/**
 * Mirrors the backend's cell-overlap rule so an obviously impossible grid is
 * flagged immediately and blocked before a round trip. The server remains the
 * authority (teacher double-booking and cross-section clashes can only be
 * checked there).
 */
const findCellConflicts = (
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

const parseSlotIndexes = (message: string): number[] => {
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

export const SectionTimetableEditorView = ({
  sectionId,
  resetSignal,
  onDirtyChange,
  onOpenPeriods,
  onSaved,
}: {
  sectionId: string;
  resetSignal: number;
  onDirtyChange: (dirty: boolean) => void;
  onOpenPeriods: () => void;
  onSaved?: (slotCount: number) => void;
}) => {
  const router = useRouter();
  const {
    data: editor,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetSectionTimetableEditor(sectionId);
  const { mutate: saveSlots, isPending: saving } = useReplaceSectionSlots();

  const [draft, setDraft] = useState<DraftSlot[]>([]);
  const [baseline, setBaseline] = useState<DraftSlot[] | null>(null);
  const [activeDay, setActiveDay] = useState<WeekDay>('MONDAY');
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [errorCells, setErrorCells] = useState<Set<string>>(new Set());
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const localIdRef = useRef(0);
  const dirtyRef = useRef(false);
  const editorRef = useRef<SectionTimetableEditor | undefined>(undefined);

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const serializedDraft = useMemo(
    () => (editor ? serializeSlots(draft, editor.periods) : ''),
    [draft, editor],
  );
  const serializedBaseline = useMemo(
    () =>
      editor && baseline ? serializeSlots(baseline, editor.periods) : null,
    [baseline, editor],
  );
  const dirty =
    serializedBaseline !== null && serializedDraft !== serializedBaseline;

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  // Adopt server state on load (and after a refetch) only while there are no
  // unsaved edits, so a background refresh cannot wipe an in-progress grid.
  useEffect(() => {
    if (!editor) return;
    if (dirtyRef.current) return;
    const next = fromEditor(editor);
    setDraft(next);
    setBaseline(next);
  }, [editor]);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  // A discard confirmation from the screen (leaving the route while it stays
  // mounted in the tab navigator) must drop the in-progress grid too.
  useEffect(() => {
    if (resetSignal === 0) return;
    const current = editorRef.current;
    if (!current) return;
    const next = fromEditor(current);
    setDraft(next);
    setBaseline(next);
    setSaveError(null);
    setErrorCells(new Set());
    setSavedMessage(null);
    setSheet(null);
  }, [resetSignal]);

  const subjectById = useMemo(() => {
    const map = new Map<string, EditorSubject>();
    (editor?.subjects ?? []).forEach((subject) =>
      map.set(subject.subjectId, subject),
    );
    return map;
  }, [editor?.subjects]);

  const combinationById = useMemo(() => {
    const map = new Map<string, EditorCombination>();
    (editor?.combinations ?? []).forEach((combination) =>
      map.set(combination.id, combination),
    );
    return map;
  }, [editor?.combinations]);

  const slotsByCell = useMemo(() => {
    const map = new Map<string, DraftSlot[]>();
    draft.forEach((slot) => {
      const key = cellKey(slot.day, slot.periodId);
      map.set(key, [...(map.get(key) ?? []), slot]);
    });
    return map;
  }, [draft]);

  const liveConflict = useMemo(
    () => (editor ? findCellConflicts(draft, editor.periods) : null),
    [draft, editor],
  );
  const tooManySlots = draft.length > MAX_SLOTS;
  const saveBlocked = !!liveConflict || tooManySlots;

  const clearMessages = () => {
    setSaveError(null);
    setErrorCells(new Set());
    setSavedMessage(null);
  };

  const handleSheetSave = (option: OptionDraft) => {
    if (!sheet) return;
    const target = sheet;
    clearMessages();
    if (target.slot) {
      const targetId = target.slot.localId;
      setDraft((prev) =>
        prev.map((slot) =>
          slot.localId === targetId
            ? {
                ...slot,
                ...option,
                subjectLabel: undefined,
                teacherLabel: undefined,
                combinationLabel: undefined,
              }
            : slot,
        ),
      );
    } else {
      localIdRef.current += 1;
      setDraft((prev) => [
        ...prev,
        {
          localId: `local-${localIdRef.current}`,
          day: target.day,
          periodId: target.periodId,
          ...option,
        },
      ]);
    }
    setSheet(null);
  };

  const handleRemove = () => {
    if (!sheet?.slot) return;
    const targetId = sheet.slot.localId;
    clearMessages();
    setDraft((prev) => prev.filter((slot) => slot.localId !== targetId));
    setSheet(null);
  };

  const discard = () => {
    if (!editor) return;
    const next = fromEditor(editor);
    setDraft(next);
    setBaseline(next);
    setSaveError(null);
    setErrorCells(new Set());
    setSavedMessage(null);
  };

  const save = () => {
    if (!editor || saving) return;
    setSavedMessage(null);

    if (liveConflict) {
      setActiveDay(liveConflict.day);
      return;
    }

    if (tooManySlots) {
      setSaveError(`A timetable can have at most ${MAX_SLOTS} slots.`);
      return;
    }

    const canonical = sortSlots(draft, editor.periods);
    const payload = canonical.map(toInput);

    saveSlots(
      { sectionId, slots: payload },
      {
        onSuccess: (data) => {
          const next = fromEditor(data);
          setDraft(next);
          setBaseline(next);
          setSaveError(null);
          setErrorCells(new Set());
          setSavedMessage('Timetable saved.');
          onSaved?.(data.slots.length);
        },
        onError: (err) => {
          const message = friendlyErrorMessage(
            err,
            'Could not save the timetable.',
          );
          const cells = new Set<string>();
          let firstErrorDay: WeekDay | null = null;
          parseSlotIndexes(message).forEach((index) => {
            const slot = canonical[index];
            if (!slot) return;
            cells.add(cellKey(slot.day, slot.periodId));
            if (firstErrorDay === null) firstErrorDay = slot.day;
          });
          if (firstErrorDay !== null) setActiveDay(firstErrorDay);
          setSaveError(message);
          setErrorCells(cells);
        },
      },
    );
  };

  if (isLoading) {
    return (
      <View className="mx-4 mt-4">
        <SkeletonList count={4} lastWidth="50%" />
      </View>
    );
  }

  if (isError || !editor) {
    return (
      <AdminErrorState
        error={error}
        title="Couldn't load this timetable"
        onRetry={() => refetch()}
      />
    );
  }

  if (editor.subjects.length === 0) {
    return (
      <EmptyState
        icon="book-open"
        title="No subjects assigned"
        subtitle="Assign subjects and teachers to this section in Manage College → Staffing before building its timetable."
        onRetry={() => router.push('/(tabs)/school')}
        retryLabel="Open Manage College"
      />
    );
  }

  if (editor.periods.length === 0) {
    return (
      <EmptyState
        icon="clock"
        title={`No ${editor.section.stream} periods set up`}
        subtitle="Add period timings for this stream in the Periods tab before filling this grid."
        onRetry={onOpenPeriods}
        retryLabel="Open Periods"
      />
    );
  }

  const periods = editor.periods;
  const sheetPeriod = sheet
    ? periods.find((period) => period.id === sheet.periodId) ?? null
    : null;
  const sheetInitial: OptionDraft | undefined = sheet?.slot
    ? {
        subjectId: sheet.slot.subjectId,
        teacherId: sheet.slot.teacherId,
        combinationId: sheet.slot.combinationId,
        language: sheet.slot.language,
      }
    : undefined;

  return (
    <>
      <View className="px-4 mt-4">
        <View className="flex-row items-center flex-wrap" style={{ gap: 8 }}>
          <Text className="text-base font-semibold text-gray-900">
            {editor.section.name}
          </Text>
          <Pill label={editor.section.stream} color={colors.accent} />
        </View>
        <Text className="text-xs text-gray-500 mt-1">
          Session {editor.section.session} · {periods.length} periods · Tap a
          cell to add or edit options.
        </Text>
      </View>

      <View className="mt-3">
        <PillTabs
          options={DAY_ORDER.map((day) => ({
            value: day,
            label: DAY_SHORT[day],
          }))}
          value={activeDay}
          onChange={setActiveDay}
        />
      </View>

      {savedMessage ? (
        <View className="mx-4 mt-3">
          <Banner tone="success">{savedMessage}</Banner>
        </View>
      ) : null}

      {liveConflict ? (
        <View className="mx-4 mt-3">
          <Banner tone="danger" title="Overlapping options in the same cell">
            {liveConflict.message}
          </Banner>
        </View>
      ) : tooManySlots ? (
        <View className="mx-4 mt-3">
          <Banner tone="danger" title="Too many slots">
            {`A timetable can have at most ${MAX_SLOTS} slots (currently ${draft.length}). Remove some options before saving.`}
          </Banner>
        </View>
      ) : null}

      {saveError ? (
        <View className="mx-4 mt-3">
          <Banner tone="danger" title="Couldn't save timetable">
            {saveError}
          </Banner>
        </View>
      ) : null}

      <View className="px-4 mt-3">
        <Text className="text-xs font-semibold text-gray-400 tracking-wide">
          {DAY_LABELS[activeDay].toUpperCase()}
        </Text>
      </View>

      {periods.map((period) => {
        const key = cellKey(activeDay, period.id);
        const options = slotsByCell.get(key) ?? [];
        const conflict = errorCells.has(key) || (liveConflict?.keys.has(key) ?? false);

        if (period.isBreak) {
          return (
            <View
              key={period.id}
              className="mx-4 mt-3 rounded-2xl bg-gray-100 px-4 py-3 flex-row items-center justify-between"
            >
              <View className="flex-1 pr-3">
                <Text className="text-xs font-semibold text-gray-500">
                  {period.label ?? 'Break'}
                </Text>
                <Text className="text-xs text-gray-400 mt-0.5">
                  {period.startTime} – {period.endTime} · Order {period.order}
                </Text>
              </View>
              <Pill label="Break" color="#D97706" />
            </View>
          );
        }

        return (
          <View
            key={period.id}
            className={`mx-4 mt-3 rounded-2xl border bg-white p-3 ${
              conflict ? 'border-red-300' : 'border-gray-100'
            }`}
            style={conflict ? { borderWidth: 1.5 } : undefined}
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center" style={{ gap: 8 }}>
                <View className="w-8 h-8 rounded-full bg-blue-50 items-center justify-center">
                  <Text className="text-xs font-bold text-blue-700">
                    {period.order}
                  </Text>
                </View>
                <View>
                  <Text className="text-sm font-semibold text-gray-900">
                    {period.startTime} – {period.endTime}
                  </Text>
                  {period.label ? (
                    <Text className="text-[11px] text-gray-400">
                      {period.label}
                    </Text>
                  ) : null}
                </View>
              </View>
              {conflict ? (
                <Pill label="Conflict" color={colors.danger} />
              ) : null}
            </View>

            <View className="mt-3" style={{ gap: 8 }}>
              {options.map((slot) => {
                const subject = subjectById.get(slot.subjectId);
                const subjectName =
                  subject?.name ?? slot.subjectLabel ?? 'Unknown subject';
                const teacherName = slot.teacherId
                  ? subject?.teachers.find((t) => t.id === slot.teacherId)?.name ??
                    slot.teacherLabel ??
                    'Teacher'
                  : null;
                const combinationCode = slot.combinationId
                  ? combinationById.get(slot.combinationId)?.code ??
                    slot.combinationLabel ??
                    'Combination'
                  : null;

                return (
                  <Pressable
                    key={slot.localId}
                    onPress={() =>
                      setSheet({
                        day: activeDay,
                        periodId: period.id,
                        slot,
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${subjectName} in period ${period.order}`}
                    style={({ pressed }) => ({
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: pressed ? '#BFDBFE' : '#E5E7EB',
                      backgroundColor: pressed ? '#EFF6FF' : '#F9FAFB',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                    })}
                  >
                    <View className="flex-1 pr-2">
                      <Text className="text-[15px] font-semibold text-gray-900">
                        {subjectName}
                      </Text>
                      <Text className="text-xs text-gray-500 mt-0.5">
                        {teacherName ?? 'No teacher assigned'}
                      </Text>
                      {combinationCode || slot.language ? (
                        <View
                          className="flex-row flex-wrap items-center mt-1.5"
                          style={{ gap: 6 }}
                        >
                          {combinationCode ? (
                            <Pill
                              label={combinationCode}
                              color={colors.accent}
                            />
                          ) : null}
                          {slot.language ? (
                            <Pill label={slot.language} color="#7C3AED" />
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                    <Feather name="edit-2" size={15} color="#9CA3AF" />
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() =>
                  setSheet({
                    day: activeDay,
                    periodId: period.id,
                    slot: null,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`Add option for period ${period.order}`}
                style={({ pressed }) => ({
                  borderRadius: 12,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: pressed ? '#93C5FD' : '#D1D5DB',
                  backgroundColor: pressed ? '#EFF6FF' : 'transparent',
                  paddingVertical: 9,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                })}
              >
                <Feather name="plus" size={14} color={colors.accent} />
                <Text className="text-xs font-semibold text-blue-600">
                  {options.length === 0
                    ? 'Free period · Add option'
                    : 'Add parallel option'}
                </Text>
              </Pressable>
            </View>
          </View>
        );
      })}

      {dirty ? (
        <View className="mx-4 mt-4" style={{ gap: 10 }}>
          <Text className="text-xs text-gray-500 text-center">
            You have unsaved changes for this section.
          </Text>
          <PrimaryButton
            label="Save timetable"
            icon="check"
            onPress={save}
            loading={saving}
            disabled={saveBlocked}
          />
          <PrimaryButton
            label="Discard changes"
            tone="neutral"
            onPress={discard}
            disabled={saving}
          />
        </View>
      ) : null}

      {sheet && sheetPeriod ? (
        <OptionFormSheet
          key={`${sheet.day}-${sheet.periodId}-${sheet.slot?.localId ?? 'new'}`}
          sectionName={editor.section.name}
          day={sheet.day}
          period={sheetPeriod}
          subjects={editor.subjects}
          combinations={editor.combinations}
          initial={sheetInitial}
          onSave={handleSheetSave}
          onRemove={sheet.slot ? handleRemove : undefined}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
};

const SectionTimetableTab = ({
  resetSignal,
  onDirtyChange,
  onOpenPeriods,
}: {
  resetSignal: number;
  onDirtyChange: (dirty: boolean) => void;
  onOpenPeriods: () => void;
}) => {
  const {
    data: sections,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetAllSections();
  const [className, setClassName] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState('');
  const [dirty, setDirty] = useState(false);

  const handleDirtyChange = useCallback(
    (next: boolean) => {
      setDirty(next);
      onDirtyChange(next);
    },
    [onDirtyChange],
  );

  const groups = useMemo(() => {
    const map = new Map<string, Section[]>();
    (sections ?? []).forEach((section) => {
      map.set(section.className, [
        ...(map.get(section.className) ?? []),
        section,
      ]);
    });
    return Array.from(map.entries()).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
  }, [sections]);

  const activeClass =
    className && groups.some(([name]) => name === className)
      ? className
      : groups[0]?.[0] ?? null;
  const classSections = activeClass
    ? groups.find(([name]) => name === activeClass)?.[1] ?? []
    : [];

  const confirmSelectionChange = (action: () => void) => {
    if (!dirty) {
      action();
      return;
    }
    Alert.alert(
      'Unsaved changes',
      'Your timetable changes for this section have not been saved.',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            handleDirtyChange(false);
            action();
          },
        },
      ],
    );
  };

  if (isLoading) {
    return (
      <View className="px-4 mt-4">
        <ChipRowSkeleton count={3} />
      </View>
    );
  }

  if (isError) {
    return (
      <AdminErrorState
        error={error}
        title="Couldn't load sections"
        onRetry={() => refetch()}
      />
    );
  }

  if (!sections || sections.length === 0) {
    return (
      <EmptyState
        icon="grid"
        title="No sections yet"
        subtitle="Create a section before building its timetable."
      />
    );
  }

  return (
    <>
      <View className="px-4 mt-4">
        <Text className="text-base font-semibold text-gray-900">
          Section timetable
        </Text>
        <Text className="text-xs text-gray-500 mt-1 leading-4">
          Pick a class and section, then fill the weekly grid. Each save
          replaces the section&apos;s whole timetable.
        </Text>
      </View>

      {activeClass ? (
        <View className="mx-4 mt-4 rounded-2xl border border-gray-100 bg-white p-4">
          <FieldLabel>Class</FieldLabel>
          <ChoiceChips
            options={groups.map(([name]) => ({
              value: name,
              label: `Class ${name}`,
            }))}
            value={activeClass}
            onChange={(next) => {
              if (next === activeClass) return;
              confirmSelectionChange(() => {
                setClassName(next);
                setSectionId('');
              });
            }}
          />

          <View className="mt-4">
            <FieldLabel>Section</FieldLabel>
            <ChoiceChips
              options={classSections.map((section) => ({
                value: section.id,
                label: `${section.name} · ${section.academicYearLabel}`,
              }))}
              value={sectionId}
              onChange={(next) => {
                if (next === sectionId) return;
                confirmSelectionChange(() => {
                  setSectionId(next);
                });
              }}
            />
          </View>
        </View>
      ) : null}

      {sectionId ? (
        <SectionTimetableEditorView
          key={sectionId}
          sectionId={sectionId}
          resetSignal={resetSignal}
          onDirtyChange={handleDirtyChange}
          onOpenPeriods={onOpenPeriods}
        />
      ) : (
        <View className="mx-4 mt-4">
          <Banner tone="info">
            Pick a section to edit its weekly timetable.
          </Banner>
        </View>
      )}
    </>
  );
};

export default SectionTimetableTab;
