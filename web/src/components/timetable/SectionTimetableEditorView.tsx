import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check, Clock, Pencil, Plus } from 'lucide-react';
import {
  useGetSectionTimetableEditor,
  useReplaceSectionSlots,
} from '@/hooks/useTimeTable';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  cellKey,
  DAY_LABELS,
  DAY_ORDER,
  DAY_SHORT,
  findCellConflicts,
  fromEditor,
  MAX_SLOTS,
  parseSlotIndexes,
  serializeSlots,
  sortSlots,
  toInput,
  type DraftSlot,
  type OptionDraft,
} from '@/lib/timeTable';
import { cn } from '@/lib/cn';
import type {
  EditorCombination,
  EditorSubject,
  PeriodView,
  SecondLanguage,
  SectionTimetableEditor,
  WeekDay,
} from '@/types/timeTable';
import {
  Banner,
  Button,
  Card,
  Pill,
  PillTabs,
  SectionTitle,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { OptionFormModal } from './OptionFormModal';

type SheetTarget = {
  day: WeekDay;
  periodId: string;
  slot: DraftSlot | null;
};

const SectionTimetableEditor = ({
  editor,
  sectionId,
  onDirtyChange,
  onSaved,
}: {
  editor: SectionTimetableEditor;
  sectionId: string;
  onDirtyChange: (dirty: boolean) => void;
  onSaved?: (slotCount: number) => void;
}) => {
  const { mutate: saveSlots, isPending: saving } = useReplaceSectionSlots();

  const [draft, setDraft] = useState<DraftSlot[]>(() => fromEditor(editor));
  const [baseline, setBaseline] = useState<DraftSlot[]>(draft);
  const [activeDay, setActiveDay] = useState<WeekDay>('MONDAY');
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [errorCells, setErrorCells] = useState<Set<string>>(new Set());
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const localIdRef = useRef(0);

  const serializedDraft = useMemo(
    () => serializeSlots(draft, editor.periods),
    [draft, editor.periods],
  );
  const serializedBaseline = useMemo(
    () => serializeSlots(baseline, editor.periods),
    [baseline, editor.periods],
  );
  const dirty = serializedDraft !== serializedBaseline;

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const subjectById = useMemo(() => {
    const map = new Map<string, EditorSubject>();
    editor.subjects.forEach((subject) => map.set(subject.subjectId, subject));
    return map;
  }, [editor.subjects]);

  const combinationById = useMemo(() => {
    const map = new Map<string, EditorCombination>();
    editor.combinations.forEach((combination) =>
      map.set(combination.id, combination),
    );
    return map;
  }, [editor.combinations]);

  const slotsByCell = useMemo(() => {
    const map = new Map<string, DraftSlot[]>();
    draft.forEach((slot) => {
      const key = cellKey(slot.day, slot.periodId);
      map.set(key, [...(map.get(key) ?? []), slot]);
    });
    return map;
  }, [draft]);

  const liveConflict = useMemo(
    () => findCellConflicts(draft, editor.periods),
    [draft, editor.periods],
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
    const next = fromEditor(editor);
    setDraft(next);
    setBaseline(next);
    setSaveError(null);
    setErrorCells(new Set());
    setSavedMessage(null);
  };

  const save = () => {
    if (saving) return;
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
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <SectionTitle title={editor.section.name} className="mb-0" />
          <Pill label={editor.section.stream} color="#2563EB" />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Session {editor.section.session} · {periods.length} periods · Click a
          cell to add or edit options.
        </p>
      </div>

      <PillTabs
        options={DAY_ORDER.map((day) => ({
          value: day,
          label: DAY_SHORT[day],
        }))}
        value={activeDay}
        onChange={setActiveDay}
      />

      {savedMessage ? <Banner tone="success">{savedMessage}</Banner> : null}

      {liveConflict ? (
        <Banner tone="danger" title="Overlapping options in the same cell">
          {liveConflict.message}
        </Banner>
      ) : tooManySlots ? (
        <Banner tone="danger" title="Too many slots">
          {`A timetable can have at most ${MAX_SLOTS} slots (currently ${draft.length}). Remove some options before saving.`}
        </Banner>
      ) : null}

      {saveError ? (
        <Banner tone="danger" title="Couldn't save timetable">
          {saveError}
        </Banner>
      ) : null}

      <p className="text-xs font-semibold tracking-wide text-subtle">
        {DAY_LABELS[activeDay].toUpperCase()}
      </p>

      <div className="space-y-3">
        {periods.map((period) => {
          const key = cellKey(activeDay, period.id);
          const options = slotsByCell.get(key) ?? [];
          const conflict =
            errorCells.has(key) || (liveConflict?.keys.has(key) ?? false);

          if (period.isBreak) {
            return (
              <div
                key={period.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {period.label ?? 'Break'}
                  </p>
                  <p className="mt-0.5 text-xs text-subtle tabular-nums">
                    {period.startTime} – {period.endTime} · Order {period.order}
                  </p>
                </div>
                <Pill label="Break" color="#D97706" />
              </div>
            );
          }

          return (
            <div
              key={period.id}
              className={cn(
                'rounded-2xl border bg-card p-3',
                conflict
                  ? 'border-destructive-border ring-1 ring-destructive-border'
                  : 'border-muted',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/10 text-xs font-bold text-accent">
                    {period.order}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-primary tabular-nums">
                      {period.startTime} – {period.endTime}
                    </p>
                    {period.label ? (
                      <p className="text-[11px] text-subtle">{period.label}</p>
                    ) : null}
                  </div>
                </div>
                {conflict ? <Pill label="Conflict" color="#DC2626" /> : null}
              </div>

              <div className="mt-3 space-y-2">
                {options.map((slot) => {
                  const subject = subjectById.get(slot.subjectId);
                  const subjectName =
                    subject?.name ?? slot.subjectLabel ?? 'Unknown subject';
                  const teacherName = slot.teacherId
                    ? (subject?.teachers.find((t) => t.id === slot.teacherId)
                        ?.name ??
                      slot.teacherLabel ??
                      'Teacher')
                    : null;
                  const combinationCode = slot.combinationId
                    ? (combinationById.get(slot.combinationId)?.code ??
                      slot.combinationLabel ??
                      'Combination')
                    : null;

                  return (
                    <button
                      key={slot.localId}
                      type="button"
                      onClick={() =>
                        setSheet({
                          day: activeDay,
                          periodId: period.id,
                          slot,
                        })
                      }
                      aria-label={`Edit ${subjectName} in period ${period.order}`}
                      className="flex w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-left transition hover:border-[#BFDBFE] hover:bg-accent-soft"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold text-primary">
                          {subjectName}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {teacherName ?? 'No teacher assigned'}
                        </span>
                        {combinationCode || slot.language ? (
                          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {combinationCode ? (
                              <Pill label={combinationCode} color="#2563EB" />
                            ) : null}
                            {slot.language ? (
                              <Pill
                                label={slot.language as SecondLanguage}
                                color="#7C3AED"
                              />
                            ) : null}
                          </span>
                        ) : null}
                      </span>
                      <Pencil
                        className="size-[15px] shrink-0 text-subtle"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    setSheet({
                      day: activeDay,
                      periodId: period.id,
                      slot: null,
                    })
                  }
                  aria-label={`Add option for period ${period.order}`}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-xs font-semibold text-accent transition hover:border-[#93C5FD] hover:bg-accent-soft"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  {options.length === 0
                    ? 'Free period · Add option'
                    : 'Add parallel option'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {dirty ? (
        <div className="space-y-2.5">
          <p className="text-center text-xs text-muted-foreground">
            You have unsaved changes for this section.
          </p>
          <Button
            icon={Check}
            onClick={save}
            loading={saving}
            disabled={saveBlocked}
            className="w-full"
          >
            Save timetable
          </Button>
          <Button
            variant="secondary"
            onClick={discard}
            disabled={saving}
            className="w-full"
          >
            Discard changes
          </Button>
        </div>
      ) : null}

      {sheet && sheetPeriod ? (
        <OptionFormModal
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
    </div>
  );
};

export const SectionTimetableEditorView = ({
  sectionId,
  onDirtyChange,
  onOpenPeriods,
  onSaved,
}: {
  sectionId: string;
  onDirtyChange: (dirty: boolean) => void;
  onOpenPeriods: () => void;
  onSaved?: (slotCount: number) => void;
}) => {
  const { data: editor, isLoading, isError, refetch } =
    useGetSectionTimetableEditor(sectionId);

  if (isLoading) {
    return <SkeletonRows count={4} />;
  }

  if (isError || !editor) {
    return (
      <Card>
        <ErrorState
          title="Couldn't load this timetable"
          subtitle="Check your connection and try again."
          onRetry={() => void refetch()}
        />
      </Card>
    );
  }

  if (editor.subjects.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={BookOpen}
          title="No subjects assigned"
          subtitle="Assign subjects and teachers to this section in Manage College → Staffing before building its timetable."
          action={
            <Link
              to="/school"
              className="inline-flex h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-strong"
            >
              Open Manage College
            </Link>
          }
        />
      </Card>
    );
  }

  if (editor.periods.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Clock}
          title={`No ${editor.section.stream} periods set up`}
          subtitle="Add period timings for this stream in the Periods tab before filling this grid."
          action={<Button onClick={onOpenPeriods}>Open Periods</Button>}
        />
      </Card>
    );
  }

  return (
    <SectionTimetableEditor
      key={sectionId}
      editor={editor}
      sectionId={sectionId}
      onDirtyChange={onDirtyChange}
      onSaved={onSaved}
    />
  );
};

// Re-exported type so callers can pass period views if needed.
export type { PeriodView };
