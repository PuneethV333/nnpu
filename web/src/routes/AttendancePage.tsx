import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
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
import { useToday } from '@/hooks/useDashboard';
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
  Pill,
} from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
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

type SaveFeedback = {
  open: boolean;
  type: 'success' | 'error';
  title?: string;
  message: string;
  retryable?: boolean;
};

const CLOSED_FEEDBACK: SaveFeedback = {
  open: false,
  type: 'success',
  message: '',
};

type RosterEditorState = {
  /** Last statuses received from the server, used to detect local edits. */
  base: Record<string, MarkStatus>;
  /** Current selections, including unsaved changes. */
  draft: Record<string, MarkStatus>;
  feedback: SaveFeedback;
};

type RosterEditorAction =
  | { type: 'sync'; roster: RosterItem[] }
  | { type: 'set-status'; studentId: string; status: MarkStatus }
  | { type: 'mark-all'; roster: RosterItem[]; status: MarkStatus }
  | { type: 'feedback'; feedback: SaveFeedback }
  | { type: 'dismiss-feedback' };

const statusesFromRoster = (roster: RosterItem[]): Record<string, MarkStatus> =>
  Object.fromEntries(roster.map((r) => [r.studentId, r.status]));

const sameStatuses = (
  a: Record<string, MarkStatus>,
  b: Record<string, MarkStatus>,
): boolean => {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => a[key] === b[key]);
};

const rosterEditorReducer = (
  state: RosterEditorState,
  action: RosterEditorAction,
): RosterEditorState => {
  switch (action.type) {
    case 'sync': {
      const base = statusesFromRoster(action.roster);
      const draft: Record<string, MarkStatus> = {};

      for (const [studentId, serverStatus] of Object.entries(base)) {
        const previousBase = state.base[studentId];
        const previousDraft = state.draft[studentId];
        const hasUnsavedEdit =
          previousBase !== undefined &&
          previousDraft !== undefined &&
          previousDraft !== previousBase;
        draft[studentId] = hasUnsavedEdit ? previousDraft : serverStatus;
      }

      if (sameStatuses(base, state.base) && sameStatuses(draft, state.draft)) {
        return state;
      }
      return { ...state, base, draft };
    }
    case 'set-status':
      if (state.draft[action.studentId] === action.status) return state;
      return {
        ...state,
        draft: { ...state.draft, [action.studentId]: action.status },
      };
    case 'mark-all':
      return {
        ...state,
        draft: Object.fromEntries(
          action.roster.map((r) => [r.studentId, action.status]),
        ),
      };
    case 'feedback':
      return { ...state, feedback: action.feedback };
    case 'dismiss-feedback':
      if (!state.feedback.open) return state;
      return { ...state, feedback: { ...state.feedback, open: false } };
    default:
      return state;
  }
};

const initialEditorState = (roster: RosterItem[]): RosterEditorState => {
  const statuses = statusesFromRoster(roster);
  return { base: statuses, draft: statuses, feedback: CLOSED_FEEDBACK };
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
              selected
                ? 'border-white text-white'
                : 'border-border text-muted-foreground',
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
  onDirtyChange,
  onSave,
}: {
  roster: RosterItem[];
  sectionId: string;
  isoDate: string;
  isLocked: boolean;
  isSaving: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onSave: (
    body: MarkAttendanceBody,
    handlers: {
      onSuccess: (result: { message: string }) => void;
      onError: (err: unknown) => void;
    },
  ) => void;
}) => {
  const [state, dispatch] = useReducer(
    rosterEditorReducer,
    roster,
    initialEditorState,
  );
  const { base, draft, feedback } = state;

  // Reconcile the draft whenever the server roster changes. Edits the user has
  // not saved yet are preserved; untouched rows follow the server (so a save
  // or a background refetch cannot wipe local changes or leave stale statuses).
  useEffect(() => {
    dispatch({ type: 'sync', roster });
  }, [roster]);

  const markedCount = roster.filter(
    (r) => (draft[r.studentId] ?? r.status) !== 'NotMarked',
  ).length;
  const unmarkedCount = roster.length - markedCount;
  const isDirty = roster.some(
    (r) => (draft[r.studentId] ?? r.status) !== (base[r.studentId] ?? r.status),
  );

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const markAll = (value: MarkStatus) => {
    if (isLocked || isSaving) return;
    dispatch({ type: 'mark-all', roster, status: value });
  };

  const handleChange = useCallback((studentId: string, value: MarkStatus) => {
    dispatch({ type: 'set-status', studentId, status: value });
  }, []);

  const dismissFeedback = () => dispatch({ type: 'dismiss-feedback' });

  const handleSave = () => {
    if (isSaving) return;

    if (unmarkedCount > 0) {
      dispatch({
        type: 'feedback',
        feedback: {
          open: true,
          type: 'error',
          title: 'Attendance incomplete',
          message: `Mark every student before saving. ${unmarkedCount} of ${roster.length} ${
            unmarkedCount === 1 ? 'student is' : 'students are'
          } still unmarked.`,
          retryable: false,
        },
      });
      return;
    }

    const entries = roster.map((r) => ({
      studentId: r.studentId,
      status: draft[r.studentId] ?? r.status,
    }));
    onSave(
      { sectionId, date: isoDate, entries },
      {
        onSuccess: (result) =>
          dispatch({
            type: 'feedback',
            feedback: {
              open: true,
              type: 'success',
              title: 'Attendance saved',
              message: result.message || 'Attendance updated successfully.',
            },
          }),
        onError: (err) =>
          dispatch({
            type: 'feedback',
            feedback: {
              open: true,
              type: 'error',
              message: errorMessage(err, 'Something went wrong. Try again.'),
              retryable: true,
            },
          }),
      },
    );
  };

  const controlsDisabled = isLocked || isSaving;

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={controlsDisabled}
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
        <div className="flex items-center gap-2">
          {isDirty && !isLocked && !isSaving ? (
            <Pill label="Unsaved changes" color="#D97706" />
          ) : null}
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            {markedCount}/{roster.length}
          </span>
        </div>
      </div>

      <div
        aria-busy={isSaving}
        className={cn(
          'overflow-hidden rounded-2xl border border-muted bg-card transition-opacity',
          isSaving && 'opacity-70',
        )}
      >
        {roster.map((item) => (
          <StudentRow
            key={item.studentId}
            item={item}
            status={draft[item.studentId] ?? item.status}
            disabled={controlsDisabled}
            onChange={handleChange}
          />
        ))}
      </div>

      <div className="pt-4">
        {!isLocked && unmarkedCount > 0 ? (
          <p className="mb-2 text-center text-xs text-muted-foreground">
            {unmarkedCount}{' '}
            {unmarkedCount === 1 ? 'student is' : 'students are'} still unmarked
            — every student must be marked before saving.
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
          {isSaving ? 'Saving attendance…' : 'Save Attendance'}
        </Button>
      </div>

      <Modal
        open={feedback.open}
        onClose={dismissFeedback}
        title={
          feedback.title ??
          (feedback.type === 'success' ? 'Saved' : "Couldn't save")
        }
        size="sm"
        footer={
          <div className="flex gap-2">
            {feedback.type === 'error' && feedback.retryable ? (
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  dismissFeedback();
                  handleSave();
                }}
              >
                Try Again
              </Button>
            ) : null}
            <Button className="flex-1" onClick={dismissFeedback}>
              {feedback.type === 'success' ? 'Done' : 'Dismiss'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col items-center py-2 text-center">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-14 place-items-center rounded-full',
              feedback.type === 'success'
                ? 'bg-[#ECFDF5] text-[#10B981]'
                : 'bg-destructive-soft text-destructive',
            )}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="size-7" />
            ) : (
              <AlertCircle className="size-7" />
            )}
          </span>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {feedback.message}
          </p>
        </div>
      </Modal>
    </>
  );
};

export default function AttendancePage() {
  usePageTitle('Attendance');

  const {
    data: sections,
    isLoading: sectionsLoading,
    isError: sectionsError,
    isFetching: sectionsFetching,
    refetch: refetchSections,
  } = useGetAllSections('current');
  const [searchParams] = useSearchParams();
  // Deep links from the teacher home / classes screen land on the right
  // section instead of an empty picker, the same way the app passes
  // `?sectionId=` from its classes tab.
  const [sectionId, setSectionId] = useState(
    searchParams.get('sectionId') ?? '',
  );
  const [dayOffset, setDayOffset] = useState(0);
  const [dirty, setDirty] = useState(false);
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

  // Anchor "Today" to the server's school day, not the device clock. A browser
  // whose clock is off (or whose timezone is misconfigured) converts `new Date()`
  // into a different IST day than the backend, so the roster would load a day the
  // home page doesn't call today. `getSchoolToday()` is only the first-paint
  // fallback until `/dashboard/today` resolves.
  const todayQuery = useToday();
  const todayKey = todayQuery.data?.date ?? getSchoolToday().key;

  const date = useMemo(
    () => shiftDate(parseDayKey(todayKey), dayOffset),
    [dayOffset, todayKey],
  );
  const isoDate = toDayKey(date);

  const statusQuery = useCheckStatus(sectionId, isoDate);
  const rosterQuery = useGetRoster(sectionId, isoDate);
  const mark = useMarkAttendance();
  const isSaving = mark.isPending;

  const status = statusQuery.data;
  const roster = rosterQuery.data;

  const isLocked = status?.isLocked ?? false;
  const isMarked = status?.isMarked ?? false;
  const disableNextDay = dayOffset >= 0;

  // A failed background refresh should not throw away a roster the admin can
  // still see (or unsaved edits on it). Only treat an error as fatal when it
  // leaves us with no data to render.
  const hasFatalLoadError =
    !!sectionId &&
    ((statusQuery.isError && !status) || (rosterQuery.isError && !roster));
  const hasStaleRefreshError =
    !!sectionId &&
    !hasFatalLoadError &&
    (statusQuery.isError || rosterQuery.isError);
  const isInitialLoad =
    !!sectionId &&
    !hasFatalLoadError &&
    !hasStaleRefreshError &&
    ((statusQuery.isLoading && !status) || (rosterQuery.isLoading && !roster));
  const isRefreshing =
    !!sectionId &&
    !isInitialLoad &&
    !hasFatalLoadError &&
    (statusQuery.isFetching || rosterQuery.isFetching);
  const isRetrying = statusQuery.isFetching || rosterQuery.isFetching;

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

  const requestSectionChange = (nextSectionId: string) => {
    if (nextSectionId === sectionId || isSaving) return;
    confirmLeave(() => setSectionId(nextSectionId));
  };

  const requestDayChange = (delta: number) => {
    if (isSaving) return;
    const nextOffset = dayOffset + delta;
    if (nextOffset > 0 || nextOffset === dayOffset) return;
    confirmLeave(() => setDayOffset(nextOffset));
  };

  const confirmPendingAction = () => {
    const action = pendingAction;
    setPendingAction(null);
    setDirty(false);
    action?.();
  };

  return (
    <div className="space-y-5" aria-busy={isInitialLoad || isSaving}>
      <PageHeader
        title="Mark Attendance"
        right={
          dirty || isSaving || isRefreshing ? (
            <div className="flex items-center gap-2">
              {isSaving || isRefreshing ? (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
                >
                  <RefreshCw
                    className="size-3.5 animate-spin text-accent"
                    aria-hidden="true"
                  />
                  {isSaving ? 'Saving attendance…' : 'Updating…'}
                </span>
              ) : null}
              {dirty && !isSaving ? (
                <Pill label="Unsaved" color="#D97706" />
              ) : null}
            </div>
          ) : undefined
        }
      />

      <section aria-label="Sections" aria-busy={sectionsFetching || isSaving}>
        {sectionsLoading ? (
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-full" />
            ))}
          </div>
        ) : sectionsError ? (
          <Banner
            tone="danger"
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                loading={sectionsFetching}
                onClick={() => void refetchSections()}
              >
                Try again
              </Button>
            }
          >
            {errorMessage(
              sectionsError,
              "Couldn't load sections. Check your connection.",
            )}
          </Banner>
        ) : sections && sections.length > 0 ? (
          <SectionPicker
            sections={sections}
            selectedId={sectionId}
            onSelect={requestSectionChange}
            disabled={isSaving}
          />
        ) : sections ? (
          <p className="text-sm text-subtle">No sections found.</p>
        ) : null}
      </section>

      <div className="flex items-center justify-center gap-6">
        <button
          type="button"
          aria-label="Previous day"
          disabled={isSaving}
          onClick={() => requestDayChange(-1)}
          className="grid size-10 place-items-center rounded-full border border-border bg-card text-label hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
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
          disabled={disableNextDay || isSaving}
          onClick={() => requestDayChange(1)}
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

      {hasFatalLoadError ? (
        <Banner
          tone="danger"
          title="Couldn't load attendance"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              loading={isRetrying}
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

      {hasStaleRefreshError ? (
        <Banner
          tone="warning"
          title="Couldn't refresh the latest attendance"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              loading={isRetrying}
              onClick={() => {
                void rosterQuery.refetch();
                void statusQuery.refetch();
              }}
            >
              Retry
            </Button>
          }
        >
          {attendanceErrorMessage(rosterQuery.error ?? statusQuery.error)}{' '}
          Showing the last loaded data; your edits are still here.
        </Banner>
      ) : null}

      {sectionId && !isInitialLoad && !hasFatalLoadError && status ? (
        <div className="space-y-3">
          {isLocked ? (
            <Banner tone="warning" className="items-center">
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

      {sectionId &&
      !isInitialLoad &&
      !hasFatalLoadError &&
      status &&
      roster &&
      roster.length > 0 ? (
        <RosterEditor
          key={`${sectionId}:${isoDate}`}
          roster={roster}
          sectionId={sectionId}
          isoDate={isoDate}
          isLocked={isLocked}
          isSaving={isSaving}
          onDirtyChange={handleDirtyChange}
          onSave={(body, handlers) => mark.mutate(body, handlers)}
        />
      ) : null}

      {sectionId &&
      !isInitialLoad &&
      !hasFatalLoadError &&
      roster &&
      roster.length === 0 ? (
        <Card>
          <EmptyState
            icon={Inbox}
            title="No students found for this section."
          />
        </Card>
      ) : null}

      <ConfirmDialog
        open={pendingAction !== null}
        title="Discard unsaved changes?"
        message="You have attendance changes that haven't been saved. Changing the section or day will discard them."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        danger
        onConfirm={confirmPendingAction}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
