import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useGetYearCalendar, useUpdateYearCalendar } from '@/hooks/useCalendar';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  apiDateToDayKey,
  daysInYear,
  getMonthDays,
  getSchoolToday,
  getYearDays,
  MONTH_LABELS,
} from '@/lib/date';
import { DAY_TYPES, DAY_TYPE_COLOR } from '@/lib/dayType';
import { cn } from '@/lib/cn';
import type {
  CalendarDay,
  CalendarDayInput,
  DayType,
  UpdateYearCalendarResult,
} from '@/types/calendar';
import {
  Banner,
  Button,
  Card,
  IconButton,
  Pill,
  SectionTitle,
} from '@/components/ui/Primitives';
import { ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { CalendarDayModal } from './CalendarDayModal';

type DayState = { type: DayType; label: string | null };
type DayStateMap = Record<string, DayState>;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const buildDays = (year: number, rows: CalendarDay[]): DayStateMap => {
  const rowsByKey = new Map<string, DayState>();
  rows.forEach((row) => {
    rowsByKey.set(apiDateToDayKey(row.date), {
      type: row.type,
      label: row.label,
    });
  });

  const result: DayStateMap = {};
  getYearDays(year).forEach((day) => {
    const row = rowsByKey.get(day.key);
    result[day.key] = row ?? {
      type: day.weekday === 0 ? 'Weekend' : 'Working',
      label: null,
    };
  });
  return result;
};

const formatDayKeyLabel = (key: string): string => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const YearCalendarEditor = ({
  year,
  rows,
  monthIndex,
  onChangeMonth,
  onDirtyChange,
}: {
  year: number;
  rows: CalendarDay[];
  monthIndex: number;
  onChangeMonth: (next: number) => void;
  onDirtyChange: (dirty: boolean) => void;
}) => {
  const { mutate: updateYear, isPending: saving } = useUpdateYearCalendar();

  const [days, setDays] = useState<DayStateMap>(() => buildDays(year, rows));
  const [baseline, setBaseline] = useState<DayStateMap>(days);
  const [hadNoRows, setHadNoRows] = useState(rows.length === 0);
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSummary, setSaveSummary] =
    useState<UpdateYearCalendarResult | null>(null);

  const pendingKeys = useMemo(() => {
    const keys: string[] = [];
    Object.keys(days).forEach((key) => {
      const current = days[key];
      const saved = baseline[key];
      if (!saved) return;
      if (
        current.type !== saved.type ||
        (current.label ?? null) !== (saved.label ?? null)
      ) {
        keys.push(key);
      }
    });
    return keys.sort();
  }, [days, baseline]);

  const pendingSet = useMemo(() => new Set(pendingKeys), [pendingKeys]);
  const pendingCount = pendingKeys.length;

  // Notify the screen so it can warn before switching year or leaving.
  useEffect(() => {
    onDirtyChange(pendingCount > 0);
  }, [pendingCount, onDirtyChange]);

  const month = useMemo(
    () => getMonthDays(year, monthIndex),
    [year, monthIndex],
  );
  const todayKey = getSchoolToday().key;

  const missingRows = Math.max(0, daysInYear(year) - rows.length);
  const canSave = !saving && (hadNoRows || pendingCount > 0);

  const applyDay = (type: DayType, label: string | null) => {
    if (!sheetKey) return;
    setSaveError(null);
    setSaveSummary(null);
    setDays((prev) => ({ ...prev, [sheetKey]: { type, label } }));
    setSheetKey(null);
  };

  const discard = () => {
    setDays({ ...baseline });
    setSaveError(null);
    setSaveSummary(null);
  };

  const save = () => {
    if (!canSave) return;
    const keysToSend = hadNoRows ? Object.keys(days).sort() : pendingKeys;
    if (keysToSend.length === 0) return;

    setSaveError(null);
    setSaveSummary(null);

    const payload: CalendarDayInput[] = keysToSend.map((key) => ({
      date: key,
      type: days[key].type,
      label: days[key].label,
    }));
    const snapshot = { ...days };

    updateYear(
      { year, days: payload },
      {
        onSuccess: (result) => {
          setDays(snapshot);
          setBaseline(snapshot);
          setHadNoRows(false);
          setSaveError(null);
          setSaveSummary(result);
          setSheetKey(null);
        },
        onError: (err) => {
          // Keep the pending edits exactly as they are; the admin can fix the
          // reported dates (e.g. attendance already marked) and retry.
          setSaveError(
            friendlyErrorMessage(err, 'Could not save the calendar.'),
          );
        },
      },
    );
  };

  const sheetState = sheetKey ? days[sheetKey] : undefined;

  return (
    <div className="space-y-4">
      {hadNoRows ? (
        <Banner tone="warning" title="This year has not been saved yet">
          {`Sundays are pre-filled as Weekend and all other days as Working. Saving writes all ${daysInYear(year)} days of ${year}.`}
        </Banner>
      ) : missingRows > 0 ? (
        <Banner tone="info" title="Some days have no calendar row yet">
          {`${missingRows} day${missingRows === 1 ? '' : 's'} in ${year} have no saved row. Attendance cannot be marked on those days until they are saved.`}
        </Banner>
      ) : null}

      {saveError ? (
        <Banner tone="danger" title="Couldn't save calendar">
          {saveError}
        </Banner>
      ) : null}

      {saveSummary ? (
        <div className="space-y-2">
          <Banner
            tone="success"
            title={`Saved ${saveSummary.year} calendar`}
          >
            {`${saveSummary.created} created · ${saveSummary.updated} updated · ${saveSummary.unchanged} unchanged.`}
          </Banner>
          {saveSummary.daysWithoutRow > 0 ? (
            <Banner
              tone="warning"
              title="Some days still have no calendar row"
            >
              {`${saveSummary.daysWithoutRow} day${saveSummary.daysWithoutRow === 1 ? '' : 's'} in ${saveSummary.year} still have no saved row. Attendance cannot be marked on those days until they are saved.`}
            </Banner>
          ) : null}
        </div>
      ) : null}

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-primary">
              {pendingCount} {pendingCount === 1 ? 'change' : 'changes'}
            </p>
            <p className="mt-0.5 text-xs text-subtle">
              {hadNoRows
                ? 'Year not saved yet — saving writes every day.'
                : pendingCount > 0
                  ? 'Edits are held locally until you save.'
                  : 'No unsaved changes.'}
            </p>
          </div>
          {hadNoRows ? (
            <Pill label="Not saved" color="#D97706" />
          ) : pendingCount > 0 ? (
            <Pill label="Unsaved" color="#2563EB" />
          ) : (
            <Pill label="Saved" color="#16A34A" />
          )}
        </div>

        <Button
          icon={Check}
          onClick={save}
          loading={saving}
          disabled={!canSave}
          className="mt-3 w-full"
        >
          {hadNoRows ? 'Save full year' : 'Save changes'}
        </Button>

        {pendingCount > 0 && !saving ? (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={discard}
              className="text-xs font-semibold text-accent hover:underline"
            >
              Discard changes
            </button>
          </div>
        ) : null}
      </Card>

      <section>
        <SectionTitle
          title={`${MONTH_LABELS[monthIndex]} ${year}`}
          right={
            <div className="flex items-center gap-1">
              <IconButton
                label="Previous month"
                disabled={monthIndex === 0}
                onClick={() => onChangeMonth(monthIndex - 1)}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </IconButton>
              <IconButton
                label="Next month"
                disabled={monthIndex === 11}
                onClick={() => onChangeMonth(monthIndex + 1)}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </IconButton>
            </div>
          }
        />

        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2">
          {DAY_TYPES.map((type) => (
            <span key={type} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{ backgroundColor: DAY_TYPE_COLOR[type] }}
              />
              <span className="text-[11px] text-muted-foreground">{type}</span>
            </span>
          ))}
        </div>

        <div className="rounded-2xl border border-muted bg-card p-2">
          <div className="grid grid-cols-7">
            {WEEKDAYS.map((label) => (
              <div key={label} className="py-1 text-center">
                <span className="text-[10px] font-semibold text-subtle">
                  {label}
                </span>
              </div>
            ))}

            {Array.from({ length: month.leadingBlanks }).map((_, index) => (
              <div key={`blank-${index}`} aria-hidden="true" />
            ))}

            {month.days.map((day) => {
              const state = days[day.key] ?? {
                type: day.weekday === 0 ? 'Weekend' : 'Working',
                label: null,
              };
              const color = DAY_TYPE_COLOR[state.type];
              const isToday = day.key === todayKey;
              const isChanged = pendingSet.has(day.key);

              return (
                <button
                  key={day.key}
                  type="button"
                  onClick={() => setSheetKey(day.key)}
                  disabled={saving}
                  aria-label={`${day.day} ${MONTH_LABELS[monthIndex]} ${year}: ${state.type}${
                    state.label ? `, ${state.label}` : ''
                  }${isChanged ? ', unsaved change' : ''}`}
                  className={cn(
                    'relative m-0.5 flex min-h-[54px] flex-col items-center rounded-[10px] border px-0.5 py-1 transition hover:opacity-80 disabled:cursor-not-allowed',
                    saving && 'opacity-60',
                  )}
                  style={{
                    borderWidth: isChanged || isToday ? 1.5 : 1,
                    borderColor: isChanged
                      ? '#2563EB'
                      : isToday
                        ? color
                        : `${color}33`,
                    backgroundColor: `${color}1A`,
                  }}
                >
                  <span className="text-[13px] font-bold text-primary">
                    {day.day}
                  </span>
                  {state.label ? (
                    <span className="max-w-full truncate text-[8px] leading-tight text-muted-foreground">
                      {state.label}
                    </span>
                  ) : null}
                  {isChanged || isToday ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-[3px] right-[3px] size-1.5 rounded-full"
                      style={{
                        backgroundColor: isChanged ? '#2563EB' : color,
                      }}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <p className="mt-3 text-xs leading-5 text-subtle">
          Click a day to change its type or label. A dot marks today; a blue
          dot marks an unsaved change.
        </p>
      </section>

      {sheetKey && sheetState ? (
        <CalendarDayModal
          key={sheetKey}
          dateLabel={formatDayKeyLabel(sheetKey)}
          initialType={sheetState.type}
          initialLabel={sheetState.label}
          onApply={applyDay}
          onClose={() => setSheetKey(null)}
        />
      ) : null}
    </div>
  );
};

export const YearCalendarView = ({
  year,
  monthIndex,
  onChangeMonth,
  onDirtyChange,
}: {
  year: number;
  monthIndex: number;
  onChangeMonth: (next: number) => void;
  onDirtyChange: (dirty: boolean) => void;
}) => {
  const query = useGetYearCalendar(year);

  if (query.isLoading) {
    return <SkeletonRows count={6} />;
  }

  if (query.isError) {
    return (
      <Card>
        <ErrorState
          title="Couldn't load the calendar"
          subtitle="Check your connection and try again."
          onRetry={() => void query.refetch()}
        />
      </Card>
    );
  }

  if (!query.isSuccess) {
    return <SkeletonRows count={6} />;
  }

  return (
    <YearCalendarEditor
      key={year}
      year={year}
      rows={query.data ?? []}
      monthIndex={monthIndex}
      onChangeMonth={onChangeMonth}
      onDirtyChange={onDirtyChange}
    />
  );
};
