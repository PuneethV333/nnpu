import { useCallback, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Inbox,
  Lock,
  RefreshCw,
  Save,
  Users,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useGetAllSections } from '@/hooks/useSections';
import {
  useCheckStatus,
  useGetRoster,
  useMarkAttendance,
} from '@/hooks/useAttendance';
import { SectionPicker } from '@/components/ui/SectionPicker';
import {
  Banner,
  Button,
  Card,
  PageHeader,
} from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/Skeleton';
import { errorMessage } from '@/lib/errorMessage';
import {
  formatDisplayDate,
  getSchoolToday,
  parseDayKey,
  shiftDate,
  toDayKey,
} from '@/lib/date';
import { STATUS_OPTIONS } from '@/types/attendance';
import type { MarkStatus, RosterItem } from '@/types/attendance';
import type { MarkAttendanceBody } from '@/types/attendance';
import { cn } from '@/lib/cn';

const attendanceErrorMessage = (err: unknown): string => {
  const status = (err as { response?: { status?: number } })?.response?.status;

  if (status === 401) {
    return 'Your session expired. Sign in again to continue.';
  }

  return errorMessage(
    err,
    "Couldn't load this section. Check your connection.",
  );
};

const AttendanceSkeleton = () => (
  <div className="space-y-3">
    <Skeleton className="h-11 w-full rounded-xl" />
    <div className="flex items-center justify-between">
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-3 w-10" />
    </div>
    <div className="overflow-hidden rounded-2xl border border-muted bg-card">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between border-b border-muted px-4 py-3 last:border-b-0"
        >
          <Skeleton className="h-4 w-36" />
          <div className="flex gap-2">
            {[0, 1, 2].map((j) => (
              <Skeleton key={j} className="size-9 rounded-full" />
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);

const StudentRow = ({
  item,
  status,
  disabled,
  onChange,
}: {
  item: RosterItem;
  status: MarkStatus;
  disabled: boolean;
  onChange: (studentId: string, value: MarkStatus) => void;
}) => (
  <div className="flex items-center justify-between gap-3 border-b border-muted px-4 py-3 last:border-b-0">
    <div className="flex min-w-0 items-center gap-3">
      {item.profilePic ? (
        <img
          src={item.profilePic}
          alt=""
          className="size-8 shrink-0 rounded-full object-cover"
        />
      ) : null}
      <p className="truncate text-[15px] font-medium text-primary">
        {item.name ?? item.studentId}
      </p>
    </div>
    <div className="flex shrink-0 gap-2">
      {STATUS_OPTIONS.map((opt) => {
        const selected = status === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            aria-label={`Mark ${item.name ?? item.studentId} ${
              opt.label === 'P'
                ? 'present'
                : opt.label === 'A'
                  ? 'absent'
                  : 'late'
            }`}
            onClick={() => onChange(item.studentId, opt.value)}
            className={cn(
              'grid size-9 place-items-center rounded-full border text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50',
              selected ? 'border-white text-white' : 'border-border text-muted-foreground',
            )}
            style={{
              backgroundColor: selected ? opt.color : '#F3F4F6',
              boxShadow: selected ? `0 0 0 3px ${opt.color}33` : undefined,
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  </div>
);

const RosterEditor = ({
  roster,
  sectionId,
  isoDate,
  isLocked,
  isSaving,
  onSave,
}: {
  roster: RosterItem[];
  sectionId: string;
  isoDate: string;
  isLocked: boolean;
  isSaving: boolean;
  onSave: (
    body: MarkAttendanceBody,
    handlers: {
      onSuccess: () => void;
      onError: (err: unknown) => void;
    },
  ) => void;
}) => {
  const [draft, setDraft] = useState<Record<string, MarkStatus>>(() =>
    Object.fromEntries(
      roster.map((r) => [r.studentId, r.status as MarkStatus]),
    ),
  );
  const [result, setResult] = useState<{
    open: boolean;
    type: 'success' | 'error';
    title?: string;
    message: string;
    retryable?: boolean;
  }>({ open: false, type: 'success', message: '' });

  const markAll = (value: MarkStatus) => {
    setDraft(Object.fromEntries(roster.map((r) => [r.studentId, value])));
  };

  const handleChange = useCallback(
    (studentId: string, value: MarkStatus) => {
      setDraft((d) => ({ ...d, [studentId]: value }));
    },
    [],
  );

  const markedCount = Object.values(draft).filter(
    (v) => v !== 'NotMarked',
  ).length;
  const unmarkedCount = roster.length - markedCount;

  const handleSave = () => {
    if (unmarkedCount > 0) {
      setResult({
        open: true,
        type: 'error',
        title: 'Attendance incomplete',
        message: `Mark every student before saving. ${unmarkedCount} of ${roster.length} ${
          unmarkedCount === 1 ? 'student is' : 'students are'
        } still unmarked.`,
        retryable: false,
      });
      return;
    }

    const entries = roster.map((r) => ({
      studentId: r.studentId,
      status: draft[r.studentId] ?? 'NotMarked',
    }));
    onSave(
      { sectionId, date: isoDate, entries },
      {
        onSuccess: () =>
          setResult({
            open: true,
            type: 'success',
            message: 'Attendance updated successfully.',
          }),
        onError: (err) => {
          setResult({
            open: true,
            type: 'error',
            message: errorMessage(err, 'Something went wrong. Try again.'),
            retryable: true,
          });
        },
      },
    );
  };

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={isLocked}
              onClick={() => markAll(opt.value)}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                backgroundColor: `${opt.color}18`,
                borderColor: `${opt.color}55`,
                color: opt.color,
              }}
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: opt.color }}
              />
              All {opt.value}
            </button>
          ))}
        </div>
        <span className="text-xs font-semibold text-muted-foreground tabular-nums">
          {markedCount}/{roster.length}
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-muted bg-card">
        {roster.map((item) => (
          <StudentRow
            key={item.studentId}
            item={item}
            status={draft[item.studentId] ?? 'NotMarked'}
            disabled={isLocked}
            onChange={handleChange}
          />
        ))}
      </div>

      <div className="pt-4">
        {unmarkedCount > 0 ? (
          <p className="mb-2 text-center text-xs text-muted-foreground">
            {unmarkedCount} {unmarkedCount === 1 ? 'student is' : 'students are'}{' '}
            still unmarked — every student must be marked before saving.
          </p>
        ) : null}
        <Button
          size="lg"
          className="w-full"
          icon={Save}
          loading={isSaving}
          disabled={isLocked}
          onClick={handleSave}
        >
          Save Attendance
        </Button>
      </div>

      <Modal
        open={result.open}
        onClose={() =>
          setResult((m) => ({ ...m, open: false }))
        }
        title={
          result.title ??
          (result.type === 'success' ? 'Saved' : "Couldn't save")
        }
        size="sm"
        footer={
          <div className="flex gap-2">
            {result.type === 'error' && result.retryable ? (
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  setResult((m) => ({ ...m, open: false }));
                  handleSave();
                }}
              >
                Try Again
              </Button>
            ) : null}
            <Button
              className="flex-1"
              onClick={() => setResult((m) => ({ ...m, open: false }))}
            >
              {result.type === 'success' ? 'Done' : 'Dismiss'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col items-center py-2 text-center">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-14 place-items-center rounded-full',
              result.type === 'success'
                ? 'bg-[#ECFDF5] text-[#10B981]'
                : 'bg-destructive-soft text-destructive',
            )}
          >
            {result.type === 'success' ? (
              <CheckCircle2 className="size-7" />
            ) : (
              <Circle className="size-7" />
            )}
          </span>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {result.message}
          </p>
        </div>
      </Modal>
    </>
  );
};

export default function AttendancePage() {
  usePageTitle('Attendance');

  const { data: sections, isLoading: sectionsLoading } = useGetAllSections();
  const [pickedSectionId, setPickedSectionId] = useState('');
  const sectionId = pickedSectionId;
  const [dayOffset, setDayOffset] = useState(0);

  const date = useMemo(
    () => shiftDate(parseDayKey(getSchoolToday().key), dayOffset),
    [dayOffset],
  );
  const isoDate = toDayKey(date);

  const statusQuery = useCheckStatus(sectionId, isoDate);
  const rosterQuery = useGetRoster(sectionId, isoDate);
  const mark = useMarkAttendance();

  const status = statusQuery.data;
  const roster = rosterQuery.data;

  const rosterKey =
    roster?.map((r) => `${r.studentId}:${r.status}`).join(',') ?? '';

  const isLocked = status?.isLocked ?? false;
  const isMarked = status?.isMarked ?? false;
  const disableNextDay = dayOffset >= 0;
  const isInitialLoad =
    !!sectionId && (statusQuery.isLoading || rosterQuery.isLoading);

  return (
    <div className="space-y-5">
      <PageHeader title="Mark Attendance" />

      <section aria-label="Sections">
        {sectionsLoading ? (
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-full" />
            ))}
          </div>
        ) : sections && sections.length > 0 ? (
          <SectionPicker
            sections={sections}
            selectedId={sectionId}
            onSelect={setPickedSectionId}
          />
        ) : sections ? (
          <p className="text-sm text-subtle">No sections found.</p>
        ) : null}
      </section>

      <div className="flex items-center justify-center gap-6">
        <button
          type="button"
          aria-label="Previous day"
          onClick={() => setDayOffset((d) => d - 1)}
          className="grid size-10 place-items-center rounded-full border border-border bg-card text-label hover:bg-muted"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <div className="min-w-40 text-center">
          <p className="text-sm font-semibold text-primary">
            {formatDisplayDate(date)}
          </p>
          {dayOffset === 0 ? (
            <span className="mt-0.5 inline-block rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
              Today
            </span>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Next day"
          disabled={disableNextDay}
          onClick={() => !disableNextDay && setDayOffset((d) => d + 1)}
          className="grid size-10 place-items-center rounded-full border border-border bg-card text-label hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>

      {!sectionId ? (
        <Card>
          <EmptyState
            icon={Users}
            title="Select a section to load the roster."
          />
        </Card>
      ) : null}

      {isInitialLoad ? <AttendanceSkeleton /> : null}

      {sectionId && (statusQuery.isError || rosterQuery.isError) ? (
        <Banner
          tone="danger"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={() => {
                void rosterQuery.refetch();
                void statusQuery.refetch();
              }}
            >
              Try again
            </Button>
          }
        >
          {attendanceErrorMessage(rosterQuery.error ?? statusQuery.error)}
        </Banner>
      ) : null}

      {sectionId && !isInitialLoad && status ? (
        <div className="space-y-3">
          {isLocked ? (
            <Banner
              tone="warning"
              className="items-center"
            >
              <span className="inline-flex items-center gap-2">
                <Lock className="size-4" aria-hidden="true" />
                Locked — attendance can only be edited for today and the
                previous day. Changes can&apos;t be saved.
              </span>
            </Banner>
          ) : isMarked ? (
            <Banner tone="info" className="items-center">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Already marked for this day. You can still make changes.
              </span>
            </Banner>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2.5 text-xs text-muted-foreground">
              <Circle className="size-4" aria-hidden="true" />
              Not marked yet.
            </div>
          )}
        </div>
      ) : null}

      {sectionId && roster && roster.length > 0 ? (
        <RosterEditor
          key={`${sectionId}:${isoDate}:${rosterKey}`}
          roster={roster}
          sectionId={sectionId}
          isoDate={isoDate}
          isLocked={isLocked}
          isSaving={mark.isPending}
          onSave={(body, handlers) => mark.mutate(body, handlers)}
        />
      ) : null}

      {sectionId && roster && roster.length === 0 && !rosterQuery.isLoading ? (
        <Card>
          <EmptyState
            icon={Inbox}
            title="No students found for this section."
          />
        </Card>
      ) : null}
    </div>
  );
}
