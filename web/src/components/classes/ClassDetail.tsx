import { Link } from 'react-router-dom';
import {
  BookOpen,
  ClipboardCheck,
  PencilLine,
  RefreshCw,
  Star,
  User,
  Users,
} from 'lucide-react';
import { useGetMySubjects } from '@/hooks/useMarks';
import { useGetStudents } from '@/hooks/useStudents';
import {
  Banner,
  Button,
  Card,
  Pill,
  SectionTitle,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import { errorMessage } from '@/lib/errorMessage';
import type { Section } from '@/types/section';

const primaryLinkClass =
  'inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-accent bg-accent px-4 text-sm font-semibold text-white shadow-[0_6px_14px_rgba(37,99,235,0.25)] transition-colors hover:bg-accent-strong';
const secondaryLinkClass =
  'inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-label transition-colors hover:bg-muted';

export const ClassDetail = ({ section }: { section: Section }) => {
  const subjectsQuery = useGetMySubjects(section.id);
  const studentsQuery = useGetStudents(section.id);

  const subjects = subjectsQuery.data ?? [];
  const students = studentsQuery.data ?? [];

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-subtle uppercase">
                Section
              </p>
              <h2 className="mt-1 text-xl font-bold text-primary">
                {section.name}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {section.className} · Academic year {section.academicYearLabel}
              </p>
            </div>
            <Pill
              label={
                section.isClassTeacher ? 'Class teacher' : 'Teaching section'
              }
              color={section.isClassTeacher ? '#D97706' : '#2563EB'}
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-4" aria-hidden="true" />
              {section.studentCount}{' '}
              {section.studentCount === 1 ? 'student' : 'students'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              {section.isClassTeacher ? (
                <Star
                  className="size-4 fill-warning text-warning"
                  aria-hidden="true"
                />
              ) : (
                <User className="size-4" aria-hidden="true" />
              )}
              {section.isClassTeacher
                ? 'You lead this section as class teacher'
                : 'You teach a subject in this section'}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to={`/attendance?sectionId=${encodeURIComponent(section.id)}`}
              className={primaryLinkClass}
            >
              <ClipboardCheck className="size-4" aria-hidden="true" />
              Mark attendance
            </Link>
            <Link
              to={`/marks?sectionId=${encodeURIComponent(section.id)}`}
              className={secondaryLinkClass}
            >
              <PencilLine className="size-4" aria-hidden="true" />
              Enter marks
            </Link>
          </div>
        </Card>

        <section
          aria-labelledby="class-students-heading"
          className="overflow-hidden rounded-2xl border border-muted bg-card"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
            <h2
              id="class-students-heading"
              className="text-base font-semibold text-primary"
            >
              Students
            </h2>
            {!studentsQuery.isLoading && !studentsQuery.isError ? (
              <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                {students.length}
              </span>
            ) : null}
          </div>

          {studentsQuery.isLoading ? (
            <div className="border-t border-muted">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 border-b border-muted px-4 py-3 last:border-b-0 sm:px-5"
                >
                  <Skeleton className="size-8 shrink-0 rounded-full" />
                  <Skeleton className="h-3.5 w-40" />
                </div>
              ))}
            </div>
          ) : studentsQuery.isError ? (
            <div className="border-t border-muted">
              <ErrorState
                title="Couldn't load students"
                subtitle={errorMessage(
                  studentsQuery.error,
                  "You may not have access to this section's roster.",
                )}
                onRetry={() => void studentsQuery.refetch()}
              />
            </div>
          ) : students.length === 0 ? (
            <div className="border-t border-muted">
              <EmptyState
                icon={Users}
                title="No students enrolled"
                subtitle="No active students are in this section yet."
              />
            </div>
          ) : (
            <ul className="border-t border-muted">
              {students.map((student) => {
                const label = student.name ?? student.id;
                return (
                  <li
                    key={student.id}
                    className="flex items-center gap-3 border-b border-muted px-4 py-3 last:border-b-0 sm:px-5"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold text-label"
                    >
                      {label.charAt(0).toUpperCase()}
                    </span>
                    <span className="truncate text-[15px] font-medium text-primary">
                      {label}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="space-y-5">
        <Card>
          <SectionTitle title="My subjects" />
          {subjectsQuery.isLoading ? (
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-8 w-24 rounded-full" />
              ))}
            </div>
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
            <div className="flex flex-col items-center py-4 text-center">
              <span
                aria-hidden="true"
                className="grid size-11 place-items-center rounded-full bg-muted text-subtle"
              >
                <BookOpen className="size-5" />
              </span>
              <p className="mt-3 text-sm text-muted-foreground">
                No subjects assigned to you in this section yet.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {subjects.map((subject) => (
                <span
                  key={subject.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent"
                >
                  {subject.name}
                  {subject.hasPractical ? (
                    <span className="rounded-full bg-card px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                      Practical
                    </span>
                  ) : null}
                </span>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
