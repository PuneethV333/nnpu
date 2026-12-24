import { useCallback, useMemo, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import { useGetAllSections } from '@/hooks/useSections';
import type { Section } from '@/types/section';
import {
  Banner,
  Card,
  ChoiceChips,
  FieldLabel,
  SectionTitle,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';
import { SectionTimetableEditorView } from './SectionTimetableEditorView';

export const SectionTimetableTab = ({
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
    refetch,
  } = useGetAllSections();
  const [className, setClassName] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState('');
  const [dirty, setDirty] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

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
      : (groups[0]?.[0] ?? null);
  const classSections = activeClass
    ? (groups.find(([name]) => name === activeClass)?.[1] ?? [])
    : [];

  const confirmSelectionChange = (action: () => void) => {
    if (!dirty) {
      action();
      return;
    }
    setPendingAction(() => action);
  };

  if (isLoading) {
    return <SkeletonRows count={3} />;
  }

  if (isError) {
    return (
      <Card>
        <ErrorState
          title="Couldn't load sections"
          subtitle="Check your connection and try again."
          onRetry={() => void refetch()}
        />
      </Card>
    );
  }

  if (!sections || sections.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={LayoutGrid}
          title="No sections yet"
          subtitle="Create a section before building its timetable."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <SectionTitle title="Section timetable" />
        <p className="text-xs leading-5 text-muted-foreground">
          Pick a class and section, then fill the weekly grid. Each save
          replaces the section&apos;s whole timetable.
        </p>
      </div>

      {activeClass ? (
        <Card className="space-y-4">
          <div>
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
          </div>

          <div>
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
          </div>
        </Card>
      ) : null}

      {sectionId ? (
        <SectionTimetableEditorView
          key={`${sectionId}-${resetKey}-${resetSignal}`}
          sectionId={sectionId}
          onDirtyChange={handleDirtyChange}
          onOpenPeriods={onOpenPeriods}
        />
      ) : (
        <Banner tone="info">
          Pick a section to edit its weekly timetable.
        </Banner>
      )}

      <ConfirmDialog
        open={pendingAction !== null}
        title="Unsaved changes"
        message="Your timetable changes for this section have not been saved."
        cancelLabel="Stay"
        confirmLabel="Discard"
        danger
        onConfirm={() => {
          const action = pendingAction;
          setPendingAction(null);
          handleDirtyChange(false);
          setResetKey((value) => value + 1);
          action?.();
        }}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
};
