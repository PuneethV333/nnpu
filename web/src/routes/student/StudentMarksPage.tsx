import { useMemo, useState } from 'react';
import { Award, BarChart3, Clock, TrendingUp, Trophy } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuth } from '@/hooks/useAuth';
import { useGetMyMarks, useGetPendingAssessments } from '@/hooks/useMarks';
import { Card, PageHeader } from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { AssessmentLeaderboard } from '@/components/marks/AssessmentLeaderboard';
import { Skeleton } from '@/components/Skeleton';
import type {
  AssessmentCategory,
  Mark,
  PendingAssessment,
} from '@/types/marks';

const VISIBLE_CATEGORIES: AssessmentCategory[] = [
  'UnitTest',
  'MidTerm',
  'FinalTheory',
  'FinalPractical',
];

const CATEGORY_LABEL: Record<AssessmentCategory, string> = {
  UnitTest: 'Unit Test',
  MidTerm: 'Mid Term',
  FinalTheory: 'Final Theory',
  FinalPractical: 'Final Practical',
  Internal: 'Internal Assessment',
};

const CHART_HEIGHT = 120;

const percentageFor = (obtained: number, max: number): number =>
  max > 0 ? Math.round((obtained / max) * 100) : 0;

const badgeColors = (percentage: number) => {
  if (percentage >= 85) {
    return { bg: '#DCFCE7', text: '#16A34A', border: '#BBF7D0' };
  }
  if (percentage >= 60) {
    return { bg: '#DBEAFE', text: '#2563EB', border: '#BFDBFE' };
  }
  return { bg: '#FEE2E2', text: '#DC2626', border: '#FECACA' };
};

const MarkRow = ({
  mark,
  onViewLeaderboard,
}: {
  mark: Mark;
  onViewLeaderboard: () => void;
}) => {
  const percentage = percentageFor(
    mark.marksObtained,
    mark.assessment.maxMarks,
  );
  const colors = badgeColors(percentage);

  return (
    <div className="border-b border-muted px-4 py-3 last:border-b-0">
      <p className="text-[15px] font-bold text-primary">
        {mark.assessment.subject?.name ?? mark.assessment.name}
      </p>
      {mark.remarks ? (
        <p className="mt-0.5 text-sm text-muted-foreground italic">
          Feedback: &ldquo;{mark.remarks}&rdquo;
        </p>
      ) : null}

      <div className="mt-2 flex items-center justify-end gap-3">
        <p className="text-base font-bold text-primary tabular-nums">
          {mark.marksObtained}
          <span className="text-sm font-normal text-subtle">
            {' '}
            / {mark.assessment.maxMarks}
          </span>
        </p>
        <span
          className="rounded-lg border px-2.5 py-1 text-sm font-bold tabular-nums"
          style={{
            backgroundColor: colors.bg,
            borderColor: colors.border,
            color: colors.text,
          }}
        >
          {percentage}%
        </span>
      </div>

      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={onViewLeaderboard}
          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-label hover:bg-border"
        >
          <Trophy className="size-3.5 text-accent" aria-hidden="true" />
          Leaderboard
        </button>
      </div>
    </div>
  );
};

const PendingRow = ({ subjectName }: { subjectName: string }) => (
  <div className="flex items-center justify-between gap-3 border-b border-muted px-4 py-3 last:border-b-0">
    <p className="text-[15px] font-semibold text-muted-foreground">
      {subjectName}
    </p>
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-subtle">
      <Clock className="size-3.5" aria-hidden="true" />
      Not updated yet
    </span>
  </div>
);

const AssessmentGroup = ({
  category,
  marks,
  pending,
  onViewLeaderboard,
}: {
  category: AssessmentCategory;
  marks: Mark[];
  pending: PendingAssessment[];
  onViewLeaderboard: (mark: Mark) => void;
}) => {
  const hasNothing = marks.length === 0 && pending.length === 0;

  return (
    <section className="overflow-hidden rounded-2xl border border-muted bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-muted bg-surface px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Award className="size-4 shrink-0 text-accent" aria-hidden="true" />
          <h2 className="truncate text-[15px] font-bold text-primary">
            {CATEGORY_LABEL[category]}
          </h2>
        </div>
        {marks.length > 0 ? (
          <span className="shrink-0 rounded-full bg-accent-soft px-3 py-1 text-[11px] font-bold text-accent">
            {marks.length} RECORD{marks.length !== 1 ? 'S' : ''} PUBLISHED
          </span>
        ) : null}
      </div>

      {hasNothing ? (
        <p className="px-4 py-4 text-sm text-subtle italic">
          No exam conducted yet for this term.
        </p>
      ) : (
        <>
          {marks.map((mark) => (
            <MarkRow
              key={mark.id}
              mark={mark}
              onViewLeaderboard={() => onViewLeaderboard(mark)}
            />
          ))}
          {pending.map((item) => (
            <PendingRow key={item.id} subjectName={item.subjectName} />
          ))}
        </>
      )}
    </section>
  );
};

const PerformanceChart = ({ marks }: { marks: Mark[] }) => {
  if (marks.length === 0) return null;

  return (
    <Card>
      <div className="mb-4 flex items-center gap-2">
        <BarChart3 className="size-[18px] text-accent" aria-hidden="true" />
        <h2 className="text-base font-semibold text-primary">
          Performance Summary Chart
        </h2>
      </div>

      <div className="overflow-x-auto pb-2">
        <div
          className="flex items-end gap-5 px-1"
          style={{ minHeight: CHART_HEIGHT + 56 }}
        >
          {marks.map((mark) => {
            const percentage = percentageFor(
              mark.marksObtained,
              mark.assessment.maxMarks,
            );
            const maxMarks = mark.assessment.maxMarks;
            const obtainedHeight =
              maxMarks > 0
                ? Math.max(2, (mark.marksObtained / maxMarks) * CHART_HEIGHT)
                : 2;
            const label = mark.assessment.subject?.name ?? mark.assessment.name;

            return (
              <div
                key={mark.id}
                className="flex w-14 shrink-0 flex-col items-center"
              >
                <div
                  className="flex items-end gap-1"
                  style={{ height: CHART_HEIGHT }}
                  title={`${label}: ${mark.marksObtained}/${mark.assessment.maxMarks} (${percentage}%)`}
                >
                  <span
                    aria-hidden="true"
                    className="w-3.5 rounded bg-accent"
                    style={{ height: obtainedHeight }}
                  />
                  <span
                    aria-hidden="true"
                    className="w-3.5 rounded bg-border"
                    style={{ height: CHART_HEIGHT }}
                  />
                </div>
                <p className="mt-2 line-clamp-2 text-center text-[10px] leading-tight text-muted-foreground">
                  {label}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center gap-4 border-t border-muted pt-3">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-accent" />
          Marks Obtained
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-border" />
          Max Possible
        </span>
      </div>
    </Card>
  );
};

const MarksSkeleton = () => (
  <div className="space-y-4">
    <Card>
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-3 w-32" />
        </div>
        <Skeleton className="size-8 rounded-full" />
      </div>
    </Card>
    <Card>
      <Skeleton className="h-4 w-52" />
      <div className="mt-4 flex h-32 items-end gap-4">
        {[70, 45, 90, 60, 80].map((height, i) => (
          <Skeleton key={i} className="w-7 rounded" style={{ height }} />
        ))}
      </div>
    </Card>
    {[0, 1, 2].map((i) => (
      <Card key={i}>
        <div className="flex items-center justify-between gap-3 border-b border-muted pb-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-5 w-28 rounded-full" />
        </div>
        {[0, 1].map((k) => (
          <div key={k} className="space-y-2 py-3">
            <Skeleton className="h-4 w-40" />
            <div className="flex justify-end">
              <Skeleton className="h-4 w-20" />
            </div>
          </div>
        ))}
      </Card>
    ))}
  </div>
);

export default function StudentMarksPage() {
  usePageTitle('Marks');

  const { user } = useAuth();
  const marksQuery = useGetMyMarks();
  const pendingQuery = useGetPendingAssessments();
  const [leaderboardAssessment, setLeaderboardAssessment] = useState<{
    id: string;
    name: string;
    maxMarks: number;
  } | null>(null);

  const marks = useMemo(() => marksQuery.data ?? [], [marksQuery.data]);
  const pending = useMemo(() => pendingQuery.data ?? [], [pendingQuery.data]);

  const { overall, gradedCount } = useMemo(() => {
    const obtained = marks.reduce((sum, m) => sum + m.marksObtained, 0);
    const max = marks.reduce((sum, m) => sum + m.assessment.maxMarks, 0);
    return {
      overall: max > 0 ? Math.round((obtained / max) * 100) : 0,
      gradedCount: marks.length,
    };
  }, [marks]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marks"
        subtitle="Published assessments and pending results"
      />

      {marksQuery.isLoading ? (
        <MarksSkeleton />
      ) : marksQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load your marks"
            subtitle="Check your connection and try again."
            onRetry={() => void marksQuery.refetch()}
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {gradedCount > 0 ? (
            <Card className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wide text-subtle">
                  OVERALL
                </p>
                <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
                  {overall}%
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Across {gradedCount} assessment
                  {gradedCount === 1 ? '' : 's'}
                </p>
              </div>
              <TrendingUp
                className="size-8 shrink-0 text-accent"
                aria-hidden="true"
              />
            </Card>
          ) : null}

          <PerformanceChart marks={marks} />

          {gradedCount === 0 ? (
            <Card>
              <EmptyState
                icon={BarChart3}
                title="No marks published yet"
                subtitle="Results appear here once your teachers publish them."
              />
            </Card>
          ) : null}

          <div className="space-y-4">
            {VISIBLE_CATEGORIES.map((category) => (
              <AssessmentGroup
                key={category}
                category={category}
                marks={marks.filter((m) => m.assessment.category === category)}
                pending={pending.filter((p) => p.category === category)}
                onViewLeaderboard={(mark) =>
                  setLeaderboardAssessment({
                    id: mark.assessment.id,
                    name: mark.assessment.name,
                    maxMarks: mark.assessment.maxMarks,
                  })
                }
              />
            ))}
          </div>
        </div>
      )}

      <Modal
        open={leaderboardAssessment !== null}
        onClose={() => setLeaderboardAssessment(null)}
        title="Leaderboard"
        subtitle={
          leaderboardAssessment
            ? `${leaderboardAssessment.name} · out of ${leaderboardAssessment.maxMarks}`
            : undefined
        }
      >
        {leaderboardAssessment ? (
          <AssessmentLeaderboard
            assessmentId={leaderboardAssessment.id}
            currentStudentId={user?.id}
          />
        ) : null}
      </Modal>
    </div>
  );
}
