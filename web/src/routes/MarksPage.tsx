import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  Save,
  Trophy,
  Users,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useGetMySections } from '@/hooks/useSections';
import { useGetStudents } from '@/hooks/useStudents';
import {
  useEnterMarks,
  useGetAssessmentMarks,
  useGetAssessments,
  useGetMySubjects,
} from '@/hooks/useMarks';
import { SectionPicker } from '@/components/ui/SectionPicker';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  Pill,
  PillTabs,
} from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/Skeleton';
import { CreateAssessmentModal } from '@/components/marks/CreateAssessmentModal';
import { AssessmentLeaderboard } from '@/components/marks/AssessmentLeaderboard';
import { MarkRow } from '@/components/marks/MarkRow';
import { errorMessage } from '@/lib/errorMessage';
import { formatEventDate } from '@/lib/date';
import { cn } from '@/lib/cn';
import {
  ASSESSMENT_CATEGORY_LABELS,
  type Assessment,
  type MySubject,
} from '@/types/marks';
import type { StudentSummary } from '@/types/auth';

const EMPTY_SUBJECTS: MySubject[] = [];
const EMPTY_ASSESSMENTS: Assessment[] = [];
const EMPTY_STUDENTS: StudentSummary[] = [];

type Mode = 'view' | 'enter';
type Draft = Record<string, string>;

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

const ChipRowSkeleton = () => (
  <div className="flex gap-2">
    {[0, 1, 2, 3].map((i) => (
      <Skeleton key={i} className="h-9 w-28 rounded-full" />
    ))}
  </div>
);

const MarkRowsSkeleton = () => (
  <div className="overflow-hidden rounded-2xl border border-muted bg-card">
    {Array.from({ length: 6 }).map((_, i) => (
      <div
        key={i}
        className="flex items-center justify-between gap-3 border-b border-muted px-4 py-3 last:border-b-0"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-3.5 w-36" />
        </div>
        <Skeleton className="h-10 w-24 rounded-xl" />
      </div>
    ))}
  </div>
);

const ModeTabs: { value: Mode; label: string }[] = [
  { value: 'view', label: 'View marks' },
  { value: 'enter', label: 'Enter marks' },
];

/**
 * Teacher marks — the web counterpart of
 * `app/components/mark-page/main/MarkEntry.tsx`.
 *
 * Flow mirrors the app: section -> subject -> assessment -> view or enter
 * marks. Unsaved entries are guarded when switching selection or leaving the
 * page, because a mis-tap on a subject pill used to lose a whole roster's
 * worth of typing with no undo.
 */
export default function MarksPage() {
  usePageTitle('Marks');

  const [searchParams] = useSearchParams();
  const [rawSectionId, setRawSectionId] = useState(
    searchParams.get('sectionId') ?? '',
  );
  const [subjectId, setSubjectId] = useState('');
  const [assessmentId, setAssessmentId] = useState('');
  const [mode, setMode] = useState<Mode>('view');
  const [draft, setDraft] = useState<Draft>({});
  const [creating, setCreating] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [feedback, setFeedback] = useState<SaveFeedback>(CLOSED_FEEDBACK);

  const sectionsQuery = useGetMySections();
  const sections = sectionsQuery.data;

  // A `?sectionId=` deep link may name a section the teacher is not assigned
  // to; drop it once the teacher's own list has loaded so no request fires
  // against it.
  const sectionId =
    rawSectionId &&
    sections &&
    !sections.some((section) => section.id === rawSectionId)
      ? ''
      : rawSectionId;

  const subjectsQuery = useGetMySubjects(sectionsQuery.data ? sectionId : '');
  const assessmentsQuery = useGetAssessments(
    sectionsQuery.data ? sectionId : '',
    subjectId,
  );
  // Scoped to the chosen subject: a section mixes combinations and second
  // languages, and marks can only be entered for students who take it.
  const studentsQuery = useGetStudents(
    sectionsQuery.data ? sectionId : '',
    subjectId || undefined,
  );
  const savedMarksQuery = useGetAssessmentMarks(assessmentId);

  const enterMarks = useEnterMarks();

  const subjects = subjectsQuery.data ?? EMPTY_SUBJECTS;
  const assessments = assessmentsQuery.data ?? EMPTY_ASSESSMENTS;
  const students = studentsQuery.data ?? EMPTY_STUDENTS;

  const assessment = useMemo(
    () => assessments.find((item) => item.id === assessmentId) ?? null,
    [assessments, assessmentId],
  );

  const savedMarks = useMemo(() => {
    const map: Record<string, number> = {};
    for (const mark of savedMarksQuery.data ?? []) {
      map[mark.studentId] = mark.marksObtained;
    }
    return map;
  }, [savedMarksQuery.data]);

  const entered = students.filter(
    (student) => draft[student.id] !== undefined,
  ).length;
  const recorded = students.filter(
    (student) => savedMarks[student.id] !== undefined,
  ).length;
  const shownCount = mode === 'view' ? recorded : entered;

  // Only entries that differ from what is already saved count as unsaved
  // work, so switching into "Enter marks" (which seeds saved values) does not
  // trigger the discard prompt by itself.
  const changedCount = students.filter((student) => {
    const raw = draft[student.id];
    if (raw === undefined) return false;
    const value = Number(raw);
    if (!Number.isFinite(value)) return true;
    return savedMarks[student.id] !== value;
  }).length;
  const isDirty = mode === 'enter' && changedCount > 0;
  const isSaving = enterMarks.isPending;

  const invalidRows = useMemo(() => {
    if (!assessment) return [];
    return students.filter((student) => {
      const raw = draft[student.id];
      if (raw === undefined) return false;
      const value = Number(raw);
      return (
        raw.trim() === '' ||
        Number.isNaN(value) ||
        value < 0 ||
        value > assessment.maxMarks
      );
    });
  }, [assessment, students, draft]);

  const invalidIds = useMemo(
    () => new Set(invalidRows.map((student) => student.id)),
    [invalidRows],
  );

  const canSave =
    !isSaving &&
    entered > 0 &&
    invalidRows.length === 0 &&
    !savedMarksQuery.isLoading;

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const confirmLeave = useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action();
        return;
      }
      setPendingAction(() => action);
    },
    [isDirty],
  );

  const selectSection = (nextSectionId: string) => {
    if (nextSectionId === sectionId || isSaving) return;
    confirmLeave(() => {
      setRawSectionId(nextSectionId);
      setSubjectId('');
      setAssessmentId('');
      setDraft({});
      setMode('view');
      setLeaderboardOpen(false);
    });
  };

  const selectSubject = (nextSubjectId: string) => {
    if (nextSubjectId === subjectId || isSaving) return;
    confirmLeave(() => {
      setSubjectId(nextSubjectId);
      setAssessmentId('');
      setDraft({});
      setMode('view');
      setLeaderboardOpen(false);
    });
  };

  const selectAssessment = (nextAssessmentId: string) => {
    if (nextAssessmentId === assessmentId || isSaving) return;
    confirmLeave(() => {
      setAssessmentId(nextAssessmentId);
      setDraft({});
      setMode('view');
      setLeaderboardOpen(false);
    });
  };

  const changeMode = (next: Mode) => {
    if (next === mode) return;
    if (next === 'view') {
      setMode('view');
      return;
    }
    // Enter mode starts from the saved values so an edit is a correction
    // rather than a full retype. Only unset ids are seeded, so a round trip
    // through view does not discard marks already typed in this session.
    setDraft((previous) => {
      const seeded: Draft = { ...previous };
      for (const [studentId, value] of Object.entries(savedMarks)) {
        if (seeded[studentId] === undefined) seeded[studentId] = String(value);
      }
      return seeded;
    });
    setMode('enter');
  };

  const handleRowChange = useCallback((studentId: string, next: string) => {
    setDraft((previous) => {
      const updated: Draft = { ...previous };
      if (next.trim() === '') {
        // A cleared box means "not entered", not a recorded zero.
        delete updated[studentId];
      } else {
        updated[studentId] = next;
      }
      return updated;
    });
  }, []);

  const closeFeedback = () =>
    setFeedback((previous) => ({ ...previous, open: false }));

  const handleSave = () => {
    if (!assessment || isSaving) return;

    if (invalidRows.length > 0) {
      setFeedback({
        open: true,
        type: 'error',
        title: 'Check the marks entered',
        message: `${invalidRows.length} ${
          invalidRows.length === 1 ? 'student has' : 'students have'
        } a blank or out-of-range value. Marks must be between 0 and ${
          assessment.maxMarks
        }.`,
        retryable: false,
      });
      return;
    }

    const entries = students
      .filter((student) => draft[student.id] !== undefined)
      .map((student) => ({
        studentId: student.id,
        marksObtained: Number(draft[student.id]),
      }));

    if (entries.length === 0) {
      setFeedback({
        open: true,
        type: 'error',
        title: 'Nothing to save',
        message: 'Enter marks for at least one student.',
        retryable: false,
      });
      return;
    }

    enterMarks.mutate(
      { assessmentId: assessment.id, entries },
      {
        onSuccess: () => {
          // The saved marks now come from the server; clear the draft and
          // show them in view mode so the sheet reflects what was stored.
          setDraft({});
          setMode('view');
          setFeedback({
            open: true,
            type: 'success',
            title: 'Marks saved',
            message: `Saved marks for ${entries.length} ${
              entries.length === 1 ? 'student' : 'students'
            }.`,
          });
        },
        onError: (err) =>
          setFeedback({
            open: true,
            type: 'error',
            message: errorMessage(err, "Couldn't save marks. Try again."),
            retryable: true,
          }),
      },
    );
  };

  const selectedSection = sections?.find(
    (section) => section.id === sectionId,
  );
  const selectedSubject = subjects.find(
    (subject) => subject.id === subjectId,
  );

  return (
    <div className="space-y-5" aria-busy={enterMarks.isPending}>
      <PageHeader
        title="Marks"
        subtitle="Create assessments and enter marks for the subjects you teach"
        right={
          isDirty || isSaving ? (
            <div className="flex items-center gap-2">
              {isSaving ? (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
                >
                  <RefreshCw
                    className="size-3.5 animate-spin text-accent"
                    aria-hidden="true"
                  />
                  Saving marks…
                </span>
              ) : null}
              {isDirty && !isSaving ? (
                <Pill label="Unsaved" color="#D97706" />
              ) : null}
            </div>
          ) : undefined
        }
      />

      <section aria-label="Sections" aria-busy={sectionsQuery.isFetching}>
        {sectionsQuery.isLoading ? (
          <ChipRowSkeleton />
        ) : sectionsQuery.isError ? (
          <Banner
            tone="danger"
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                loading={sectionsQuery.isFetching}
                onClick={() => void sectionsQuery.refetch()}
              >
                Try again
              </Button>
            }
          >
            {errorMessage(
              sectionsQuery.error,
              "Couldn't load your sections. Check your connection.",
            )}
          </Banner>
        ) : sections && sections.length > 0 ? (
          <SectionPicker
            sections={sections}
            selectedId={sectionId}
            onSelect={selectSection}
            sortByStudentCount={false}
            disabled={isSaving}
          />
        ) : sections ? (
          <Card>
            <EmptyState
              icon={Users}
              title="No sections assigned"
              subtitle="You will see sections here once you are assigned to teach one, or made class teacher."
            />
          </Card>
        ) : null}
      </section>

      {sectionId ? (
        <section
          aria-labelledby="marks-subject-heading"
          className="space-y-2.5"
        >
          <h2
            id="marks-subject-heading"
            className="text-xs font-semibold tracking-wide text-subtle uppercase"
          >
            Subject
          </h2>

          {subjectsQuery.isLoading ? (
            <ChipRowSkeleton />
          ) : subjectsQuery.isError ? (
            <Banner
              tone="danger"
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RefreshCw}
                  loading={subjectsQuery.isFetching}
                  onClick={() => void subjectsQuery.refetch()}
                >
                  Try again
                </Button>
              }
            >
              {errorMessage(
                subjectsQuery.error,
                "Couldn't load your subjects.",
              )}
            </Banner>
          ) : subjects.length === 0 ? (
            <Card>
              <EmptyState
                icon={BookOpen}
                title="No subjects here"
                subtitle="No subjects are assigned to you for this section."
              />
            </Card>
          ) : (
            <PillTabs
              options={subjects.map((subject) => ({
                value: subject.id,
                label: subject.name,
              }))}
              value={subjectId}
              onChange={selectSubject}
            />
          )}
        </section>
      ) : null}

      {sectionId && subjectId && subjects.length > 0 ? (
        <section
          aria-labelledby="marks-assessment-heading"
          className="space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="marks-assessment-heading"
              className="text-xs font-semibold tracking-wide text-subtle uppercase"
            >
              Assessment
            </h2>
            <Button
              variant="secondary"
              size="sm"
              icon={Plus}
              disabled={isSaving}
              onClick={() => setCreating(true)}
            >
              New assessment
            </Button>
          </div>

          {assessmentsQuery.isLoading ? (
            <ChipRowSkeleton />
          ) : assessmentsQuery.isError ? (
            <Banner
              tone="danger"
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RefreshCw}
                  loading={assessmentsQuery.isFetching}
                  onClick={() => void assessmentsQuery.refetch()}
                >
                  Try again
                </Button>
              }
            >
              {errorMessage(
                assessmentsQuery.error,
                "Couldn't load assessments for this subject.",
              )}
            </Banner>
          ) : assessments.length === 0 ? (
            <Card>
              <EmptyState
                icon={ClipboardList}
                title="No assessments yet"
                subtitle="Create one to start entering marks for this subject."
              />
            </Card>
          ) : (
            <PillTabs
              options={assessments.map((item) => ({
                value: item.id,
                label: `${item.name} · ${
                  ASSESSMENT_CATEGORY_LABELS[item.category] ?? item.category
                } · max ${item.maxMarks}`,
              }))}
              value={assessmentId}
              onChange={selectAssessment}
            />
          )}
        </section>
      ) : null}

      {assessment ? (
        <section
          aria-labelledby="marks-entry-heading"
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="marks-entry-heading"
                className="text-base font-semibold text-primary"
              >
                {assessment.name}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {ASSESSMENT_CATEGORY_LABELS[assessment.category] ??
                  assessment.category}{' '}
                · out of {assessment.maxMarks}
                {assessment.date
                  ? ` · ${formatEventDate(assessment.date)}`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={Trophy}
                onClick={() => setLeaderboardOpen(true)}
              >
                Leaderboard
              </Button>
              <PillTabs
                options={ModeTabs}
                value={mode}
                onChange={changeMode}
              />
            </div>
          </div>

          {studentsQuery.isError ? (
            <Banner
              tone="danger"
              title="Couldn't load the students"
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RefreshCw}
                  loading={studentsQuery.isFetching}
                  onClick={() => void studentsQuery.refetch()}
                >
                  Try again
                </Button>
              }
            >
              {errorMessage(
                studentsQuery.error,
                "Couldn't load this section's roster.",
              )}
            </Banner>
          ) : null}

          {savedMarksQuery.isError ? (
            <Banner
              tone="warning"
              title="Couldn't load already-recorded marks"
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RefreshCw}
                  loading={savedMarksQuery.isFetching}
                  onClick={() => void savedMarksQuery.refetch()}
                >
                  Retry
                </Button>
              }
            >
              You can still enter marks; saving will overwrite what is stored.
            </Banner>
          ) : null}

          {studentsQuery.isLoading ||
          (savedMarksQuery.isLoading && !savedMarksQuery.isError) ? (
            <MarkRowsSkeleton />
          ) : studentsQuery.isError ? null : students.length === 0 ? (
            <Card>
              <EmptyState
                icon={Users}
                title="No students yet"
                subtitle="This section has no students."
              />
            </Card>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  {mode === 'view'
                    ? recorded === 0
                      ? 'Nothing recorded for this assessment yet.'
                      : `Showing ${recorded} recorded ${
                          recorded === 1 ? 'mark' : 'marks'
                        }.`
                    : entered === 0
                      ? 'Enter marks for one or more students, then save.'
                      : `${entered} ${
                          entered === 1 ? 'mark' : 'marks'
                        } entered.`}
                </p>
                <p
                  className={cn(
                    'shrink-0 text-xs font-semibold tabular-nums',
                    invalidRows.length > 0
                      ? 'text-destructive-strong'
                      : 'text-muted-foreground',
                  )}
                >
                  {shownCount}/{students.length}{' '}
                  {mode === 'view' ? 'recorded' : 'entered'}
                </p>
              </div>

              <div className="overflow-hidden rounded-2xl border border-muted bg-card">
                {students.map((student: StudentSummary) => (
                  <MarkRow
                    key={student.id}
                    student={student}
                    value={
                      mode === 'view'
                        ? savedMarks[student.id] !== undefined
                          ? String(savedMarks[student.id])
                          : ''
                        : draft[student.id] ?? ''
                    }
                    readOnly={mode === 'view'}
                    maxMarks={assessment.maxMarks}
                    invalid={invalidIds.has(student.id)}
                    onChange={handleRowChange}
                  />
                ))}
              </div>

              {mode === 'enter' && invalidRows.length > 0 ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-destructive-strong"
                >
                  Marks must be between 0 and {assessment.maxMarks}. Fix{' '}
                  {invalidRows.length}{' '}
                  {invalidRows.length === 1 ? 'entry' : 'entries'} before
                  saving.
                </p>
              ) : null}

              {mode === 'enter' ? (
                <Button
                  size="lg"
                  className="w-full"
                  icon={Save}
                  loading={isSaving}
                  disabled={!canSave}
                  onClick={handleSave}
                >
                  {isSaving ? 'Saving marks…' : 'Save marks'}
                </Button>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {creating && sectionId && subjectId && selectedSubject ? (
        <CreateAssessmentModal
          sectionId={sectionId}
          sectionName={selectedSection?.name ?? ''}
          subjectId={subjectId}
          subjectName={selectedSubject.name}
          hasPractical={selectedSubject.hasPractical}
          onClose={() => setCreating(false)}
          onCreated={(createdId) => {
            setAssessmentId(createdId);
            setDraft({});
            setMode('view');
          }}
        />
      ) : null}

      {assessment && leaderboardOpen ? (
        <Modal
          open
          onClose={() => setLeaderboardOpen(false)}
          title="Leaderboard"
          subtitle={`${assessment.name} · out of ${assessment.maxMarks}`}
        >
          <AssessmentLeaderboard assessmentId={assessment.id} />
        </Modal>
      ) : null}

      <Modal
        open={feedback.open}
        onClose={closeFeedback}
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
                  closeFeedback();
                  handleSave();
                }}
              >
                Try again
              </Button>
            ) : null}
            <Button className="flex-1" onClick={closeFeedback}>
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

      <ConfirmDialog
        open={pendingAction !== null}
        title="Discard entered marks?"
        message={`You have unsaved marks for ${entered} ${
          entered === 1 ? 'student' : 'students'
        }. Changing the selection will clear them. This cannot be undone.`}
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        danger
        onConfirm={() => {
          const action = pendingAction;
          setPendingAction(null);
          setDraft({});
          action?.();
        }}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
