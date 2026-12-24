import { useState } from 'react';
import { Clock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useDeletePeriod, useGetPeriods } from '@/hooks/useTimeTable';
import { useToast } from '@/hooks/useToast';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import type { PeriodView, Stream } from '@/types/timeTable';
import {
  Banner,
  Button,
  Card,
  IconButton,
  Pill,
  PillTabs,
  SectionTitle,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';
import { PeriodFormModal } from './PeriodFormModal';

const STREAM_OPTIONS: { value: Stream; label: string }[] = [
  { value: 'Science', label: 'Science' },
  { value: 'Commerce', label: 'Commerce' },
];

type FormTarget = { mode: 'create' } | { mode: 'edit'; period: PeriodView };

export const PeriodsTab = () => {
  const [stream, setStream] = useState<Stream>('Science');
  const [form, setForm] = useState<FormTarget | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PeriodView | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { showToast } = useToast();

  const { data: periods, isLoading, isError, refetch } = useGetPeriods(stream);
  const {
    mutate: removePeriod,
    isPending: deleting,
    variables: deletingId,
  } = useDeletePeriod();

  return (
    <div className="space-y-4">
      <div>
        <SectionTitle title="Periods" />
        <p className="text-xs leading-5 text-muted-foreground">
          Each stream has its own period timings. Orders are unique across both
          streams, so the order ranges do not overlap.
        </p>
      </div>

      <PillTabs options={STREAM_OPTIONS} value={stream} onChange={setStream} />

      <Button
        icon={Plus}
        onClick={() => setForm({ mode: 'create' })}
        className="w-full sm:w-auto"
      >
        Add {stream} period
      </Button>

      {actionError ? (
        <Banner
          tone="danger"
          title="Could not delete period"
          action={
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          }
        >
          {actionError}
        </Banner>
      ) : null}

      {isLoading ? (
        <SkeletonRows count={5} />
      ) : isError ? (
        <Card>
          <ErrorState
            title="Couldn't load periods"
            subtitle="Check your connection and try again."
            onRetry={() => void refetch()}
          />
        </Card>
      ) : !periods || periods.length === 0 ? (
        <Card>
          <EmptyState
            icon={Clock}
            title={`No ${stream} periods yet`}
            subtitle="Add the period timings for this stream before building a section timetable."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          {periods.map((period, idx) => {
            return (
              <div
                key={period.id}
                className={
                  idx !== periods.length - 1
                    ? 'flex items-center gap-3 border-b border-muted px-4 py-3'
                    : 'flex items-center gap-3 px-4 py-3'
                }
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/10 text-xs font-bold text-accent">
                  {period.order}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-primary tabular-nums">
                    {period.startTime} – {period.endTime}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {period.isBreak ? (
                      <Pill label="Break" color="#D97706" />
                    ) : null}
                    {period.label ? (
                      <span className="truncate text-xs text-muted-foreground">
                        {period.label}
                      </span>
                    ) : !period.isBreak ? (
                      <span className="text-xs text-subtle">Period</span>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <IconButton
                    label={`Edit period ${period.order}`}
                    disabled={deleting}
                    onClick={() => setForm({ mode: 'edit', period })}
                  >
                    <Pencil className="size-4 text-accent" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Delete period ${period.order}`}
                    disabled={deleting}
                    onClick={() => setConfirmDelete(period)}
                    className="text-destructive"
                  >
                    <Trash2
                      className="size-4 text-destructive"
                      aria-hidden="true"
                    />
                  </IconButton>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {form ? (
        <PeriodFormModal
          key={form.mode === 'edit' ? form.period.id : `new-${stream}`}
          stream={stream}
          initial={form.mode === 'edit' ? form.period : null}
          existingPeriods={periods ?? []}
          onClose={() => setForm(null)}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Delete period?"
        message={
          confirmDelete
            ? `Period ${confirmDelete.order} (${confirmDelete.startTime}–${confirmDelete.endTime}) will be removed from ${stream}.`
            : undefined
        }
        confirmLabel="Delete"
        danger
        loading={
          deleting && confirmDelete !== null && deletingId === confirmDelete.id
        }
        onConfirm={() => {
          if (!confirmDelete) return;
          const period = confirmDelete;
          removePeriod(period.id, {
            onSuccess: () => {
              showToast({
                tone: 'success',
                title: 'Period deleted',
                message: `${stream} · Period ${period.order}`,
              });
              setConfirmDelete(null);
            },
            onError: (err) => {
              setConfirmDelete(null);
              setActionError(
                friendlyErrorMessage(err, 'Could not delete the period.'),
              );
            },
          });
        }}
        onClose={() => {
          if (!deleting) setConfirmDelete(null);
        }}
      />
    </div>
  );
};
