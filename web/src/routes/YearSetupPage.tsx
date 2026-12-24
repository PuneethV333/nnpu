import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useSetupYear } from '@/hooks/useYearSetup';
import { getSchoolToday } from '@/lib/date';
import { defaultFixedHolidays } from '@/lib/schoolHolidays';
import type { SetupHoliday, SetupYearResult } from '@/types/yearSetup';
import { Button, PageHeader, Pill } from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import { SetupConfigureStep } from '@/components/year-setup/SetupConfigureStep';
import { SetupCalendarSummaryStep } from '@/components/year-setup/SetupCalendarSummaryStep';
import { SetupTimetablesStep } from '@/components/year-setup/SetupTimetablesStep';

type Step = 1 | 2 | 3;

const STEP_LABELS: { step: Step; label: string }[] = [
  { step: 1, label: 'Sections' },
  { step: 2, label: 'Calendar' },
  { step: 3, label: 'Timetables' },
];

export default function YearSetupPage() {
  usePageTitle('New Year Setup');
  const navigate = useNavigate();
  const defaultYear = getSchoolToday().year + 1;

  const [step, setStep] = useState<Step>(1);
  const [year, setYear] = useState(defaultYear);
  const [scienceSections, setScienceSections] = useState(2);
  const [commerceSections, setCommerceSections] = useState(2);
  const [copyStaffing, setCopyStaffing] = useState(true);
  const [holidays, setHolidays] = useState<SetupHoliday[]>(() =>
    defaultFixedHolidays(defaultYear),
  );
  const [result, setResult] = useState<SetupYearResult | null>(null);
  const [slotCounts, setSlotCounts] = useState<Record<string, number>>({});
  const [dirty, setDirty] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [pendingLeave, setPendingLeave] = useState(false);

  const {
    mutate: runSetup,
    isPending: submitting,
    error: setupError,
    reset: resetMutation,
  } = useSetupYear();

  const handleDirtyChange = useCallback((next: boolean) => {
    setDirty(next);
  }, []);

  const handleSlotCountChange = useCallback(
    (sectionId: string, count: number) => {
      setSlotCounts((prev) => ({ ...prev, [sectionId]: count }));
    },
    [],
  );

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const resetWizard = useCallback(() => {
    const freshYear = getSchoolToday().year + 1;
    resetMutation();
    setStep(1);
    setYear(freshYear);
    setScienceSections(2);
    setCommerceSections(2);
    setCopyStaffing(true);
    setHolidays(defaultFixedHolidays(freshYear));
    setResult(null);
    setSlotCounts({});
    setDirty(false);
    setResetSignal((value) => value + 1);
  }, [resetMutation]);

  const leave = useCallback(() => {
    resetWizard();
    navigate('/home');
  }, [resetWizard, navigate]);

  const requestLeave = useCallback(() => {
    if (!dirty) {
      leave();
      return;
    }
    setPendingLeave(true);
  }, [dirty, leave]);

  const handleChangeYear = (next: number) => {
    if (next === year) return;
    resetMutation();
    setYear(next);
    setHolidays(defaultFixedHolidays(next));
  };

  const handleSubmit = () => {
    if (submitting) return;
    runSetup(
      {
        year,
        scienceSections,
        commerceSections,
        copyStaffing,
        holidays,
      },
      {
        onSuccess: (data) => {
          setResult(data);
          const counts: Record<string, number> = {};
          data.allSectionsForYear.forEach((s) => {
            counts[s.id] = s.slotCount;
          });
          setSlotCounts(counts);
          setStep(2);
        },
      },
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="New Year Setup"
        subtitle="Admin"
        right={
          <div className="flex items-center gap-2">
            {dirty ? <Pill label="Unsaved" color="#D97706" /> : null}
            <Button
              variant="secondary"
              icon={ChevronLeft}
              onClick={requestLeave}
            >
              Back
            </Button>
          </div>
        }
      />

      <div className="flex gap-2">
        {STEP_LABELS.map((item) => {
          const active = item.step === step;
          const completed = item.step < step;
          return (
            <div
              key={item.step}
              className="flex-1 rounded-full px-2 py-1.5 text-center"
              style={{
                backgroundColor: active
                  ? '#2563EB'
                  : completed
                    ? '#DCFCE7'
                    : '#E5E7EB',
              }}
            >
              <span
                className="text-[11px] font-semibold"
                style={{
                  color: active
                    ? '#FFFFFF'
                    : completed
                      ? '#166534'
                      : '#4B5563',
                }}
              >
                {item.step}. {item.label}
              </span>
            </div>
          );
        })}
      </div>

      {step === 1 ? (
        <SetupConfigureStep
          year={year}
          onChangeYear={handleChangeYear}
          scienceSections={scienceSections}
          onChangeScience={setScienceSections}
          commerceSections={commerceSections}
          onChangeCommerce={setCommerceSections}
          copyStaffing={copyStaffing}
          onChangeCopyStaffing={setCopyStaffing}
          holidays={holidays}
          onChangeHolidays={setHolidays}
          submitting={submitting}
          error={setupError}
          onSubmit={handleSubmit}
        />
      ) : null}

      {step === 2 && result ? (
        <SetupCalendarSummaryStep
          result={result}
          onContinue={() => setStep(3)}
        />
      ) : null}

      {step === 3 && result ? (
        <SetupTimetablesStep
          yearLabel={result.academicYear.label}
          sections={result.allSectionsForYear}
          slotCounts={slotCounts}
          onSlotCountChange={handleSlotCountChange}
          resetSignal={resetSignal}
          onDirtyChange={handleDirtyChange}
          onFinish={requestLeave}
        />
      ) : null}

      <ConfirmDialog
        open={pendingLeave}
        title="Unsaved changes"
        message="Your timetable changes have not been saved."
        cancelLabel="Stay"
        confirmLabel="Discard"
        danger
        onConfirm={() => {
          setPendingLeave(false);
          leave();
        }}
        onClose={() => setPendingLeave(false)}
      />
    </div>
  );
}
