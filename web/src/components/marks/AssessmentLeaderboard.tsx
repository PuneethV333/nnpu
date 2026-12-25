import { useState } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import { useGetAssessmentLeaderboard } from '@/hooks/useMarks';
import { Banner, Button, PillTabs } from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import { errorMessage } from '@/lib/errorMessage';
import { cn } from '@/lib/cn';
import type { LeaderboardEntry, LeaderboardScope } from '@/types/marks';

const SCOPE_OPTIONS: { value: LeaderboardScope; label: string }[] = [
  { value: 'section', label: 'This section' },
  { value: 'class', label: 'Whole class' },
];

const rankBadgeClass = (rank: number) => {
  if (rank === 1) {
    return 'border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]';
  }
  if (rank === 2) {
    return 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]';
  }
  if (rank === 3) {
    return 'border-[#FED7AA] bg-[#FFEDD5] text-[#C2410C]';
  }
  return 'border-transparent bg-muted text-label';
};

const LeaderboardRow = ({
  entry,
  isCurrentStudent,
  showSection,
}: {
  entry: LeaderboardEntry;
  isCurrentStudent: boolean;
  showSection: boolean;
}) => (
  <div
    className={cn(
      'flex items-center gap-3 border-b border-muted px-4 py-3 last:border-b-0',
      isCurrentStudent && 'bg-accent-soft/60',
    )}
  >
    <span
      aria-label={`Rank ${entry.rank}`}
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full border text-xs font-bold tabular-nums',
        rankBadgeClass(entry.rank),
      )}
    >
      {entry.rank}
    </span>
    <div className="min-w-0 flex-1">
      <p className="flex items-center gap-2 truncate text-[15px] font-medium text-primary">
        <span className="truncate">{entry.name}</span>
        {isCurrentStudent ? (
          <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
            YOU
          </span>
        ) : null}
      </p>
      <p className="text-xs text-muted-foreground tabular-nums">
        {entry.percentage}%
        {showSection ? (
          <>
            {' · '}
            <span className="font-medium text-subtle">
              {entry.sectionName}
            </span>
          </>
        ) : null}
      </p>
    </div>
    <p className="shrink-0 text-sm font-bold text-primary tabular-nums">
      {entry.marksObtained}
      <span className="text-xs font-normal text-subtle">
        {' '}
        / {entry.maxMarks}
      </span>
    </p>
  </div>
);

/** Ranked results for one assessment; used in both teacher and student views. */
export const AssessmentLeaderboard = ({
  assessmentId,
  currentStudentId,
}: {
  assessmentId: string;
  currentStudentId?: string;
}) => {
  const [scope, setScope] = useState<LeaderboardScope>('section');
  const query = useGetAssessmentLeaderboard(assessmentId, scope);
  const leaderboard = query.data;

  return (
    <div className="space-y-4">
      <PillTabs options={SCOPE_OPTIONS} value={scope} onChange={setScope} />

      {query.isLoading ? (
        <div className="overflow-hidden rounded-2xl border border-muted bg-card">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-3 border-b border-muted px-4 py-3 last:border-b-0"
            >
              <Skeleton className="size-8 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-36" />
                <Skeleton className="h-3 w-12" />
              </div>
              <Skeleton className="h-4 w-14" />
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <Banner
          tone="danger"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              loading={query.isFetching}
              onClick={() => void query.refetch()}
            >
              Try again
            </Button>
          }
        >
          {errorMessage(
            query.error,
            "Couldn't load this leaderboard. Check your connection.",
          )}
        </Banner>
      ) : !leaderboard || leaderboard.entries.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No results yet"
          subtitle="Marks need to be entered before a leaderboard can be shown."
        />
      ) : (
        <div>
          <p className="mb-3 text-xs text-muted-foreground">
            {leaderboard.subjectName} ·{' '}
            {leaderboard.scope === 'class'
              ? `${leaderboard.className} (all sections)`
              : leaderboard.sectionName}{' '}
            · {leaderboard.entries.length}{' '}
            {leaderboard.entries.length === 1 ? 'student' : 'students'} ranked
          </p>
          <div className="overflow-hidden rounded-2xl border border-muted bg-card">
            {leaderboard.entries.map((entry) => (
              <LeaderboardRow
                key={`${entry.studentId}-${entry.sectionId}`}
                entry={entry}
                isCurrentStudent={entry.studentId === currentStudentId}
                showSection={leaderboard.scope === 'class'}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
