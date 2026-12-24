import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { getSchoolToday } from '@/lib/date';
import {
  IconButton,
  PageHeader,
  Pill,
} from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import { YearCalendarView } from '@/components/calendar/YearCalendarView';

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

export default function CalendarAdminPage() {
  usePageTitle('Academic Calendar');
  const today = getSchoolToday();
  const [year, setYear] = useState(today.year);
  const [monthIndex, setMonthIndex] = useState(today.month - 1);
  const [dirty, setDirty] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const handleDirtyChange = useCallback((next: boolean) => {
    setDirty(next);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const confirmLeave = useCallback(
    (action: () => void) => {
      if (!dirty) {
        action();
        return;
      }
      setPendingAction(() => action);
    },
    [dirty],
  );

  const changeYear = (next: number) => {
    if (next === year || next < MIN_YEAR || next > MAX_YEAR) return;
    confirmLeave(() => setYear(next));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Academic Calendar"
        subtitle="Admin"
        right={dirty ? <Pill label="Unsaved" color="#D97706" /> : undefined}
      />

      <div className="flex items-center justify-between gap-3">
        <IconButton
          label="Previous year"
          disabled={year <= MIN_YEAR}
          onClick={() => changeYear(year - 1)}
        >
          <ChevronLeft className="size-[18px]" aria-hidden="true" />
        </IconButton>

        <div className="text-center">
          <p className="text-lg font-bold text-primary tabular-nums">{year}</p>
          {year === today.year ? (
            <p className="text-[11px] text-accent">This year</p>
          ) : (
            <button
              type="button"
              onClick={() => changeYear(today.year)}
              className="text-[11px] font-semibold text-accent hover:underline"
            >
              Back to {today.year}
            </button>
          )}
        </div>

        <IconButton
          label="Next year"
          disabled={year >= MAX_YEAR}
          onClick={() => changeYear(year + 1)}
        >
          <ChevronRight className="size-[18px]" aria-hidden="true" />
        </IconButton>
      </div>

      <YearCalendarView
        key={`${year}-${resetKey}`}
        year={year}
        monthIndex={monthIndex}
        onChangeMonth={setMonthIndex}
        onDirtyChange={handleDirtyChange}
      />

      <ConfirmDialog
        open={pendingAction !== null}
        title="Unsaved changes"
        message="Your calendar changes have not been saved."
        cancelLabel="Stay"
        confirmLabel="Discard"
        danger
        onConfirm={() => {
          const action = pendingAction;
          setPendingAction(null);
          setDirty(false);
          setResetKey((value) => value + 1);
          action?.();
        }}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
