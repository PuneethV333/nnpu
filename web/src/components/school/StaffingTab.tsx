import { useState } from 'react';
import { Award, ChevronRight, Check, Star } from 'lucide-react';
import {
  useAssignSubjects,
  useGetAllSections,
  useGetSectionAssignments,
  useSetClassTeacher,
} from '@/hooks/useSections';
import { useGetTeachers } from '@/hooks/useUsers';
import { errorMessage } from '@/lib/errorMessage';
import type { SectionSubjectAssignment } from '@/types/section';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Pill,
  SectionTitle,
} from '@/components/ui/Primitives';
import {
  EmptyState,
  ErrorState,
  SkeletonRows,
} from '@/components/ui/Feedback';
import { SectionChips } from './SectionChips';
import { TeacherPickerModal } from './TeacherPickerModal';
import { CreateTeacherCard } from './CreateTeacherCard';
import { CreateAdminCard } from './CreateAdminCard';

type PickerTarget =
  | { kind: 'class' }
  | { kind: 'subject'; assignment: SectionSubjectAssignment };

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

const SectionStaffing = ({ sectionId }: { sectionId: string }) => {
  const { data, isLoading, isError, refetch } =
    useGetSectionAssignments(sectionId);
  const teacherList = useGetTeachers();
  const pool = teacherList.data ?? [];
  const { mutate: setClassTeacher, isPending: savingClassTeacher } =
    useSetClassTeacher();
  const { mutate: assignSubjects, isPending: savingSubjects } =
    useAssignSubjects();

  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger';
    title: string;
    message: string;
  } | null>(null);

  if (isLoading) return <SkeletonRows count={4} />;

  if (isError || !data) {
    return (
      <ErrorState
        title="Couldn't load staffing"
        subtitle="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  }

  const serverIds = (s: SectionSubjectAssignment) =>
    s.teachers.map((t) => t.id);

  const effectiveIds = (s: SectionSubjectAssignment) =>
    Object.prototype.hasOwnProperty.call(draft, s.subjectId)
      ? draft[s.subjectId]
      : serverIds(s);

  const nameOf = (id: string) =>
    pool.find((t) => t.id === id)?.name ??
    data.subjects
      .flatMap((s) => s.teachers)
      .find((t) => t.id === id)?.name ??
    'Teacher';

  const labelFor = (s: SectionSubjectAssignment, ids: string[]) => {
    const names =
      ids.length === 0
        ? []
        : Object.prototype.hasOwnProperty.call(draft, s.subjectId)
          ? ids.map(nameOf)
          : s.teachers.map((t) => t.name ?? 'Teacher');
    return names.length > 0 ? names.join(', ') : 'Nobody';
  };

  const changed = data.subjects.filter(
    (s) => !sameSet(effectiveIds(s), serverIds(s)),
  );

  const pickClassTeacher = (teacherId: string | null) => {
    setPicker(null);
    setFeedback(null);
    setClassTeacher(
      { sectionId, body: { teacherId } },
      {
        onSuccess: () =>
          setFeedback({
            tone: 'success',
            title: 'Saved',
            message: 'Class teacher updated.',
          }),
        onError: (err) =>
          setFeedback({
            tone: 'danger',
            title: 'Could not change class teacher',
            message: errorMessage(err),
          }),
      },
    );
  };

  const toggleSubjectTeacher = (
    s: SectionSubjectAssignment,
    teacherId: string | null,
  ) => {
    setDraft((prev) => {
      const current = Object.prototype.hasOwnProperty.call(prev, s.subjectId)
        ? prev[s.subjectId]
        : serverIds(s);
      const next =
        teacherId === null
          ? []
          : current.includes(teacherId)
            ? current.filter((id) => id !== teacherId)
            : [...current, teacherId];
      return { ...prev, [s.subjectId]: next };
    });
  };

  const save = () => {
    setFeedback(null);
    assignSubjects(
      {
        sectionId,
        body: {
          assignments: data.subjects.map((s) => ({
            subjectId: s.subjectId,
            teacherIds: effectiveIds(s),
          })),
        },
      },
      {
        onSuccess: () => {
          setDraft({});
          setFeedback({
            tone: 'success',
            title: 'Saved',
            message: 'Subject teachers updated.',
          });
        },
        onError: (err) =>
          setFeedback({
            tone: 'danger',
            title: 'Could not save',
            message: errorMessage(err),
          }),
      },
    );
  };

  const unstaffed = data.subjects.filter(
    (s) => effectiveIds(s).length === 0,
  ).length;

  return (
    <div className="space-y-4">
      {feedback ? (
        <Banner
          tone={feedback.tone}
          title={feedback.title}
          action={
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          }
        >
          {feedback.message}
        </Banner>
      ) : null}

      <section>
        <SectionTitle title="Class teacher" />
        <Card>
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FFFBEB]">
              <Star className="size-[18px] text-warning" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-primary">
                {data.classTeacher?.name ??
                  (data.classTeacher ? 'Teacher' : 'Not assigned')}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {data.sectionName} · {data.session}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={savingClassTeacher}
              onClick={() => setPicker({ kind: 'class' })}
            >
              {savingClassTeacher
                ? 'Saving…'
                : data.classTeacher
                  ? 'Change'
                  : 'Assign'}
            </Button>
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle
          title="Subject teachers"
          right={
            unstaffed > 0 ? (
              <Pill label={`${unstaffed} unstaffed`} color="#D97706" />
            ) : null
          }
        />
        {data.subjects.length === 0 ? (
          <Card>
            <p className="py-4 text-center text-sm text-subtle">
              No subjects in this section yet.
            </p>
          </Card>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-muted bg-card">
            {data.subjects.map((s, idx) => {
              const ids = effectiveIds(s);
              const isDirty = !sameSet(ids, serverIds(s));
              return (
                <button
                  key={s.subjectId}
                  type="button"
                  onClick={() => setPicker({ kind: 'subject', assignment: s })}
                  aria-label={`Teachers for ${s.subjectName}`}
                  className={
                    idx !== data.subjects.length - 1
                      ? 'flex w-full items-center gap-3 border-b border-muted px-4 py-3 text-left transition hover:bg-muted'
                      : 'flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-muted'
                  }
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-medium text-primary">
                        {s.subjectName}
                      </span>
                      {s.hasPractical ? (
                        <Award
                          className="size-3 shrink-0 text-accent"
                          aria-label="Has practical"
                        />
                      ) : null}
                      {ids.length > 1 ? (
                        <Pill label={`${ids.length} teachers`} color="#2563EB" />
                      ) : null}
                    </span>
                    <span
                      className="mt-0.5 block truncate text-xs"
                      style={{
                        color:
                          ids.length > 0
                            ? isDirty
                              ? '#2563EB'
                              : '#6B7280'
                            : '#D97706',
                        fontWeight: isDirty ? 600 : 400,
                      }}
                    >
                      {labelFor(s, ids)}
                      {isDirty ? ' · unsaved' : ''}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-[18px] shrink-0 text-subtle"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {changed.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            icon={Check}
            onClick={save}
            loading={savingSubjects}
            className="sm:flex-1"
          >
            Save {changed.length} change{changed.length > 1 ? 's' : ''}
          </Button>
          <Button
            variant="secondary"
            onClick={() => setDraft({})}
            disabled={savingSubjects}
          >
            Discard
          </Button>
        </div>
      ) : null}

      {picker ? (
        <TeacherPickerModal
          title={
            picker.kind === 'class'
              ? 'Class teacher'
              : picker.assignment.subjectName
          }
          subtitle={
            picker.kind === 'class'
              ? data.sectionName
              : `${data.sectionName} · ${
                  effectiveIds(picker.assignment).length
                } selected`
          }
          teachers={pool}
          isLoading={teacherList.isLoading}
          subjectId={
            picker.kind === 'subject'
              ? picker.assignment.subjectId
              : undefined
          }
          noneLabel={
            picker.kind === 'class' ? 'Unassign class teacher' : 'Nobody'
          }
          multiple={picker.kind === 'subject'}
          selectedIds={
            picker.kind === 'class'
              ? data.classTeacher
                ? [data.classTeacher.id]
                : []
              : effectiveIds(picker.assignment)
          }
          onToggle={(id) =>
            picker.kind === 'class'
              ? pickClassTeacher(id)
              : toggleSubjectTeacher(picker.assignment, id)
          }
          onClose={() => setPicker(null)}
        />
      ) : null}
    </div>
  );
};

export const StaffingTab = () => {
  const { data: sections, isLoading, isError, refetch } = useGetAllSections();
  const [sectionId, setSectionId] = useState('');

  return (
    <div className="space-y-4">
      <SectionTitle title="Staffing" />

      {isLoading ? (
        <SkeletonRows count={2} />
      ) : isError ? (
        <ErrorState
          title="Couldn't load sections"
          subtitle="Check your connection and try again."
          onRetry={() => void refetch()}
        />
      ) : !sections || sections.length === 0 ? (
        <Card>
          <EmptyState
            title="No sections yet"
            subtitle="Create a section to staff it."
          />
        </Card>
      ) : (
        <>
          <Card>
            <FieldLabel>Section</FieldLabel>
            <SectionChips
              sections={sections}
              selectedIds={sectionId ? [sectionId] : []}
              onToggle={(id) => setSectionId(id === sectionId ? '' : id)}
            />
          </Card>

          {sectionId ? (
            <SectionStaffing key={sectionId} sectionId={sectionId} />
          ) : (
            <Banner tone="info">
              Pick a section to see its class teacher and who teaches each
              subject.
            </Banner>
          )}
        </>
      )}

      <section className="space-y-3">
        <SectionTitle title="Create teacher" />
        <CreateTeacherCard />
      </section>

      <section className="space-y-3">
        <SectionTitle title="Create admin" />
        <CreateAdminCard />
      </section>
    </div>
  );
};
