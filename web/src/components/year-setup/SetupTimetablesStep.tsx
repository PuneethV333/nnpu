import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Users,
} from 'lucide-react';
import type { SetupSectionSummary } from '@/types/yearSetup';
import {
  Banner,
  Button,
  Card,
  Pill,
} from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';
import { SectionTimetableEditorView } from '@/components/timetable/SectionTimetableEditorView';

export const SetupTimetablesStep = ({
  yearLabel,
  sections,
  slotCounts,
  onSlotCountChange,
  resetSignal,
  onDirtyChange,
  onFinish,
}: {
  yearLabel: string;
  sections: SetupSectionSummary[];
  slotCounts: Record<string, number>;
  onSlotCountChange: (sectionId: string, count: number) => void;
  resetSignal: number;
  onDirtyChange: (dirty: boolean) => void;
  onFinish: () => void;
}) => {
  const navigate = useNavigate();
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const handleDirtyChange = useCallback(
    (next: boolean) => {
      setEditorDirty(next);
      onDirtyChange(next);
    },
    [onDirtyChange],
  );

  const confirmLeaveEditor = (action: () => void) => {
    if (!editorDirty) {
      action();
      return;
    }
    setPendingAction(() => action);
  };

  if (sections.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={LayoutGrid}
          title={`No sections in ${yearLabel}`}
          subtitle="Go back to add at least one Science or Commerce section before building timetables."
          action={<Button onClick={onFinish}>Done</Button>}
        />
      </Card>
    );
  }

  if (activeSectionId) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => confirmLeaveEditor(() => setActiveSectionId(null))}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-label transition hover:bg-muted"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            All sections
          </button>
          <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            Overlapping cells &amp; teacher clashes are checked automatically.
          </p>
        </div>

        <SectionTimetableEditorView
          key={`${activeSectionId}-${resetSignal}`}
          sectionId={activeSectionId}
          onDirtyChange={handleDirtyChange}
          onOpenPeriods={() => navigate('/timetable')}
          onSaved={(count) => onSlotCountChange(activeSectionId, count)}
        />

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
            action?.();
          }}
          onClose={() => setPendingAction(null)}
        />
      </div>
    );
  }

  const completedCount = sections.filter(
    (s) => (slotCounts[s.id] ?? s.slotCount) > 0,
  ).length;
  const unstaffedCount = sections.filter((s) => s.subjectCount === 0).length;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-primary">
          3. Create timetables ({completedCount}/{sections.length})
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Pick each section to fill its weekly grid. Duplicate options inside a
          cell are blocked instantly, and teacher clashes across sections are
          caught when saving.
        </p>
      </div>

      {unstaffedCount > 0 ? (
        <Banner tone="warning" title="Some sections have no subjects yet">
          {`${unstaffedCount} section${unstaffedCount === 1 ? '' : 's'} have no subjects assigned. Assign subjects and teachers in Manage College → Staffing before building their timetable.`}
        </Banner>
      ) : null}

      <Card className="overflow-hidden p-0">
        {sections.map((section, idx) => {
          const slots = slotCounts[section.id] ?? section.slotCount;
          const isDone = slots > 0;
          const unstaffed = section.subjectCount === 0;

          return (
            <button
              key={section.id}
              type="button"
              onClick={() => setActiveSectionId(section.id)}
              className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-surface ${
                idx !== sections.length - 1 ? 'border-b border-muted' : ''
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[15px] font-semibold text-primary">
                    {section.name}
                  </span>
                  {section.stream ? (
                    <Pill
                      label={section.stream}
                      color={
                        section.stream === 'Science' ? '#2563EB' : '#7C3AED'
                      }
                    />
                  ) : null}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {unstaffed
                    ? 'No subjects assigned'
                    : `${section.subjectCount} subject${section.subjectCount === 1 ? '' : 's'}`}
                  {` · ${slots} slot${slots === 1 ? '' : 's'}`}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {isDone ? (
                  <Pill label="Saved" color="#16A34A" />
                ) : unstaffed ? (
                  <Pill label="Needs staffing" color="#D97706" />
                ) : (
                  <Pill label="Pending" color="#6B7280" />
                )}
                <ChevronRight
                  className="size-[18px] text-subtle"
                  aria-hidden="true"
                />
              </span>
            </button>
          );
        })}
      </Card>

      <div className="space-y-2.5">
        {unstaffedCount > 0 ? (
          <Button
            variant="secondary"
            icon={Users}
            size="lg"
            onClick={() => navigate('/school')}
            className="w-full"
          >
            Open Manage College → Staffing
          </Button>
        ) : null}
        <Button
          icon={Check}
          size="lg"
          onClick={onFinish}
          className="w-full"
        >
          {completedCount === sections.length
            ? 'Finish setup'
            : 'Finish for now'}
        </Button>
      </div>
    </div>
  );
};
