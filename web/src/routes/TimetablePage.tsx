import { useCallback, useEffect, useState } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { PageHeader, Pill, PillTabs } from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import { PeriodsTab } from '@/components/timetable/PeriodsTab';
import { SectionTimetableTab } from '@/components/timetable/SectionTimetableTab';

type TimetableTab = 'periods' | 'sections';

const TABS: { value: TimetableTab; label: string }[] = [
  { value: 'periods', label: 'Periods' },
  { value: 'sections', label: 'Section timetable' },
];

export default function TimetablePage() {
  usePageTitle('Timetable');
  const [tab, setTab] = useState<TimetableTab>('periods');
  const [dirty, setDirty] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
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

  const switchTab = (next: TimetableTab) => {
    if (next === tab) return;
    if (!dirty) {
      setTab(next);
      return;
    }
    setPendingAction(() => () => setTab(next));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Timetable"
        subtitle="Admin"
        right={dirty ? <Pill label="Unsaved" color="#D97706" /> : undefined}
      />

      <PillTabs options={TABS} value={tab} onChange={switchTab} />

      {tab === 'periods' ? (
        <PeriodsTab />
      ) : (
        <SectionTimetableTab
          resetSignal={resetSignal}
          onDirtyChange={handleDirtyChange}
          onOpenPeriods={() => switchTab('periods')}
        />
      )}

      <ConfirmDialog
        open={pendingAction !== null}
        title="Unsaved changes"
        message="Your timetable changes have not been saved."
        cancelLabel="Stay"
        confirmLabel="Discard"
        danger
        onConfirm={() => {
          const action = pendingAction;
          setPendingAction(null);
          setDirty(false);
          setResetSignal((value) => value + 1);
          action?.();
        }}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
