import { Link } from 'react-router-dom';
import { LayoutGrid, RefreshCw, Star } from 'lucide-react';
import { useCheckStatus } from '@/hooks/useAttendance';
import { useToday } from '@/hooks/useDashboard';
import { useGetMySections } from '@/hooks/useSections';
import { Banner, Button, Card, Pill } from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import { errorMessage } from '@/lib/errorMessage';
import { getSchoolToday } from '@/lib/date';
import type { Section } from '@/types/section';

const statusPill = ({
  isWorkingDay,
  isLoading,
  status,
}: {
  isWorkingDay: boolean;
  isLoading: boolean;
  status: { isMarked: boolean; isLocked: boolean } | undefined;
}) => {
  if (!isWorkingDay) return { label: 'Non-working day', color: '#6B7280' };
  if (isLoading) return null;
  if (status?.isLocked) return { label: 'Locked', color: '#6B7280' };
  if (status?.isMarked) return { label: 'Marked', color: '#16A34A' };
  return { label: 'Not marked', color: '#D97706' };
};

const SectionStatusCard = ({
  section,
  date,
  isWorkingDay,
}: {
  section: Section;
  date: string;
  isWorkingDay: boolean;
}) => {
  const statusQuery = useCheckStatus(section.id, date);
  const pill = statusPill({
    isWorkingDay,
    isLoading: statusQuery.isLoading,
    status: statusQuery.data,
  });

  return (
    <Link
      to={`/attendance?sectionId=${encodeURIComponent(section.id)}`}
      className="group flex items-center justify-between gap-3 rounded-2xl border border-muted bg-card p-4 transition-colors hover:border-border hover:bg-surface"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[15px] font-semibold text-primary">
            {section.name}
          </p>
          {section.isClassTeacher ? (
            <Star
              className="size-3.5 shrink-0 fill-warning text-warning"
              aria-label="Class teacher"
            />
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {section.academicYearLabel} · {section.studentCount}{' '}
          {section.studentCount === 1 ? 'student' : 'students'}
        </p>
      </div>

      {pill ? (
        <Pill label={pill.label} color={pill.color} />
      ) : (
        <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
      )}
    </Link>
  );
};

/**
 * The teacher's sections with today's attendance status, mirroring the app's
 * "My Sections" block. Each card deep-links to attendance with that section
 * already selected.
 */
export const TeacherSections = () => {
  const {
    data: sections,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useGetMySections();
  const todayQuery = useToday();

  const todayKey = todayQuery.data?.date ?? getSchoolToday().key;
  const isWorkingDay = todayQuery.data?.type === 'Working';

  return (
    <section aria-labelledby="my-sections-heading">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2
          id="my-sections-heading"
          className="text-base font-semibold text-primary"
        >
          My sections
        </h2>
        <Link
          to="/classes"
          className="text-sm font-semibold text-accent transition-colors hover:text-accent-strong"
        >
          Open classes
        </Link>
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-muted bg-card p-4"
            >
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-2 h-3 w-32" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <Banner
          tone="danger"
          title="Couldn't load your sections"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              loading={isFetching}
              onClick={() => void refetch()}
            >
              Try again
            </Button>
          }
        >
          {errorMessage(error, 'Check your connection and try again.')}
        </Banner>
      ) : !sections || sections.length === 0 ? (
        <Card>
          <EmptyState
            icon={LayoutGrid}
            title="No sections assigned yet"
            subtitle="Sections you teach or are class teacher of will show up here."
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map((section) => (
            <SectionStatusCard
              key={section.id}
              section={section}
              date={todayKey}
              isWorkingDay={isWorkingDay}
            />
          ))}
        </div>
      )}
    </section>
  );
};
