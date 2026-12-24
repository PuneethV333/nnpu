import { Link } from 'react-router-dom';
import { ChevronRight, Clock, GraduationCap, RefreshCw } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToday } from '@/hooks/useDashboard';
import { useLatestAnnouncements } from '@/hooks/useAnnouncements';
import { useGetMySummary } from '@/hooks/useAttendance';
import { useGetTodaysTimeTable } from '@/hooks/useTimeTable';
import { DayTypeChip } from '@/components/DayTypeChip';
import { AnnouncementsSection } from '@/components/home/AnnouncementsSection';
import { ProgressCard } from '@/components/attendance/ProgressCard';
import { TimetableSlotCard } from '@/components/timetable/TimetableSlotCard';
import { Banner, Button, Card } from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import {
  formatLongDay,
  getMonthRange,
  getSchoolToday,
  greetingFor,
  MONTH_LABELS,
  parseDayKey,
} from '@/lib/date';
import { errorStatus } from '@/lib/queryRetry';

export default function StudentHomePage() {
  usePageTitle('Home');

  const { user } = useAuth();
  const todayQuery = useToday();
  const announcementsQuery = useLatestAnnouncements();

  const todayKey = todayQuery.data?.date ?? getSchoolToday().key;
  const todayDate = parseDayKey(todayKey);
  const today = todayQuery.data;

  const { from: monthFrom, to: monthTo } = getMonthRange(
    todayDate.getFullYear(),
    todayDate.getMonth(),
  );
  const summaryQuery = useGetMySummary(monthFrom, monthTo);
  const timetableQuery = useGetTodaysTimeTable();

  const name = user?.details?.name ?? '';
  const section = user?.section;
  const sectionLabel = section?.name ?? null;
  const studentLanguage = user?.language ?? null;
  const todaySlots = timetableQuery.data?.slots ?? [];
  const isWorkingDay = today?.type === 'Working';
  const timetableNotFound = errorStatus(timetableQuery.error) === 404;

  const filteredSlots = todaySlots.map((slot) => ({
    ...slot,
    options: slot.options.filter(
      (opt) => opt.language === null || opt.language === studentLanguage,
    ),
  }));

  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-x-6">
        <div className="min-w-0">
          <p className="text-[13px] text-muted-foreground">
            {greetingFor(new Date())}
          </p>
          <h1 className="mt-1 truncate text-2xl font-bold tracking-[-0.02em] text-primary sm:text-[28px]">
            {name || 'Welcome back'}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <p className="text-[13px] text-muted-foreground">
            {formatLongDay(todayDate)}
          </p>
          {today?.type && <DayTypeChip type={today.type} />}
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        {sectionLabel ? (
          <Link
            to="/profile"
            className="group flex items-center justify-between gap-4 rounded-2xl border border-muted bg-card p-4 transition hover:border-border hover:bg-surface sm:p-5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"
              >
                <GraduationCap className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wide text-subtle uppercase">
                  My Class
                </p>
                <p className="mt-0.5 truncate text-lg font-bold text-primary">
                  {sectionLabel}
                </p>
                {section?.classTeacher?.details?.name ? (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    Class Teacher: {section.classTeacher.details.name}
                  </p>
                ) : null}
              </div>
            </div>
            <ChevronRight
              className="size-5 shrink-0 text-subtle transition group-hover:text-label"
              aria-hidden="true"
            />
          </Link>
        ) : null}

        {summaryQuery.isLoading ? (
          <Card>
            <Skeleton className="h-3 w-28" />
            <Skeleton className="mt-3 h-9 w-24" />
            <Skeleton className="mt-4 h-2 w-full rounded-full" />
          </Card>
        ) : (
          <ProgressCard
            title="Attendance This Month"
            percentage={summaryQuery.data?.percentage ?? 0}
            subtitle={`${MONTH_LABELS[todayDate.getMonth()]} ${todayDate.getFullYear()}`}
            color="#2563EB"
          />
        )}
      </div>

      <section aria-labelledby="todays-class-heading" className="space-y-3">
        <h2
          id="todays-class-heading"
          className="text-base font-semibold text-primary"
        >
          Today&apos;s Class
        </h2>

        {today && today.type !== 'Working' ? (
          <Banner
            tone={today.type === 'Holiday' ? 'warning' : 'info'}
            title={`${today.type}${today.label ? `: ${today.label}` : ''}`}
          />
        ) : null}

        {timetableQuery.isLoading ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-2xl border border-muted bg-card p-4"
              >
                <Skeleton className="h-8 w-12" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : timetableQuery.isError ? (
          <Card>
            {timetableNotFound ? (
              <EmptyState
                icon={Clock}
                title="Timetable isn't available yet"
                subtitle="Your section or combination may not be set up. Contact the school office if this continues."
              />
            ) : (
              <ErrorState
                title="Couldn't load today's classes"
                subtitle="Check your connection and try again."
                onRetry={() => void timetableQuery.refetch()}
              />
            )}
          </Card>
        ) : filteredSlots.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center px-4 py-8 text-center">
              <span
                aria-hidden="true"
                className="grid size-12 place-items-center rounded-full bg-muted text-subtle"
              >
                <Clock className="size-5" />
              </span>
              <p className="mt-3 text-sm font-medium text-label">
                {today && today.type !== 'Working'
                  ? `Not a working day${today.label ? ` — ${today.label}` : ''}.`
                  : 'No classes scheduled for today.'}
              </p>
            </div>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {filteredSlots.map((slot) => (
              <TimetableSlotCard
                key={slot.periodId}
                startTime={slot.startTime}
                endTime={slot.endTime}
                isBreak={slot.isBreak}
                label={slot.label}
                options={slot.options}
                highlightCurrent={isWorkingDay}
              />
            ))}
          </div>
        )}
      </section>

      <AnnouncementsSection
        announcements={announcementsQuery.data ?? []}
        isLoading={announcementsQuery.isLoading}
        isError={announcementsQuery.isError}
      />

      {summaryQuery.isError ? (
        <Banner
          tone="warning"
          title="Attendance summary unavailable"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={() => void summaryQuery.refetch()}
            >
              Retry
            </Button>
          }
        >
          We couldn&apos;t load your attendance percentage for this month.
        </Banner>
      ) : null}
    </div>
  );
}
