import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToday } from '@/hooks/useDashboard';
import { useGetCalendarRange } from '@/hooks/useCalendar';
import { useGetMyAttendance, useGetMySummary } from '@/hooks/useAttendance';
import { ProgressCard } from '@/components/attendance/ProgressCard';
import { MonthlyAttendanceGrid } from '@/components/attendance/MonthlyAttendanceGrid';
import { Banner, Button, Card, PageHeader } from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import {
  formatDayLabel,
  formatRangeLabel,
  getMonthRange,
  getSchoolToday,
  getWeekDays,
  getWeekRange,
  getYearRange,
  MONTH_LABELS,
  parseDayKey,
  toDayKey,
  utcDayKey,
} from '@/lib/date';
import { errorMessage } from '@/lib/errorMessage';
import type { AttendanceStatus, MyAttendanceRecord } from '@/types/attendance';
import type { DayType } from '@/types/calendar';

type BadgeStatus = AttendanceStatus | Exclude<DayType, 'Working'>;

const STATUS_STYLE: Record<
  BadgeStatus,
  { bg: string; text: string; label: string; border?: string }
> = {
  Present: { bg: '#DCFCE7', text: '#16A34A', label: 'Present' },
  Late: { bg: '#FEF3C7', text: '#D97706', label: 'Late' },
  Absent: { bg: '#FEE2E2', text: '#DC2626', label: 'Absent' },
  NotMarked: {
    bg: '#FFFFFF',
    text: '#6B7280',
    label: 'Not Marked',
    border: '#E5E7EB',
  },
  Holiday: {
    bg: '#FEF3C7',
    text: '#B45309',
    label: 'Holiday',
    border: '#FDE68A',
  },
  Weekend: {
    bg: '#FEF3C7',
    text: '#B45309',
    label: 'Weekend',
    border: '#FDE68A',
  },
  Exam: {
    bg: '#EEF2FF',
    text: '#4338CA',
    label: 'Exam',
    border: '#C7D2FE',
  },
  Event: {
    bg: '#E0F2FE',
    text: '#0369A1',
    label: 'Event',
    border: '#BAE6FD',
  },
};

const StatusBadge = ({ status }: { status: BadgeStatus }) => {
  const s = STATUS_STYLE[status];
  return (
    <span
      className="inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{
        backgroundColor: s.bg,
        color: s.text,
        border: s.border ? `1px solid ${s.border}` : undefined,
      }}
    >
      {s.label}
    </span>
  );
};

const AttendanceRow = ({
  date,
  record,
  dayType,
}: {
  date: Date;
  record: MyAttendanceRecord | null;
  /** Calendar type for this date. A non-Working day without a record is shown
   *  as Holiday/Weekend/Exam/Event, not as "Not Marked". */
  dayType?: DayType | null;
}) => {
  const nonWorkingType = dayType && dayType !== 'Working' ? dayType : null;
  const status = record?.status ?? nonWorkingType ?? 'NotMarked';

  return (
    <div className="flex items-center justify-between gap-3 border-b border-muted px-4 py-3 last:border-b-0">
      <p className="text-sm text-label">{formatDayLabel(date)}</p>
      <StatusBadge status={status} />
    </div>
  );
};

export default function StudentAttendancePage() {
  usePageTitle('Attendance');

  const todayQuery = useToday();
  const todayKey = todayQuery.data?.date ?? getSchoolToday().key;
  const todayDate = useMemo(() => parseDayKey(todayKey), [todayKey]);

  const [weekOffset, setWeekOffset] = useState(0);
  const [monthYear, setMonthYear] = useState(() => todayDate.getFullYear());
  const [month, setMonth] = useState(() => todayDate.getMonth());

  const { monday, saturday } = getWeekRange(weekOffset, todayDate);
  const weekFrom = toDayKey(monday);
  const weekTo = toDayKey(saturday);
  const weekDays = getWeekDays(monday);

  const weekQuery = useGetMyAttendance(weekFrom, weekTo);
  // The weekly rows need the calendar too, so a holiday/weekend without an
  // attendance row is labelled by its day type instead of "Not Marked".
  const weekCalendarQuery = useGetCalendarRange(weekFrom, weekTo);

  const { from: monthFrom, to: monthTo } = getMonthRange(monthYear, month);
  const calendarQuery = useGetCalendarRange(monthFrom, monthTo);
  const monthlyAttendanceQuery = useGetMyAttendance(monthFrom, monthTo);
  const monthlySummaryQuery = useGetMySummary(monthFrom, monthTo);

  const { from: yearFrom, to: yearTo } = getYearRange();
  const yearlySummaryQuery = useGetMySummary(yearFrom, yearTo);

  const weekRecordByDate = useMemo(
    () => new Map((weekQuery.data ?? []).map((a) => [utcDayKey(a.date), a])),
    [weekQuery.data],
  );

  const weekCalendarByDate = useMemo(
    () =>
      new Map(
        (weekCalendarQuery.data ?? []).map((c) => [utcDayKey(c.date), c.type]),
      ),
    [weekCalendarQuery.data],
  );

  const weekCounts = useMemo(() => {
    const records = weekQuery.data ?? [];
    const present = records.filter(
      (a) => a.status === 'Present' || a.status === 'Late',
    ).length;
    const marked = records.filter((a) => a.status !== 'NotMarked').length;
    const absent = records.filter((a) => a.status === 'Absent').length;
    const late = records.filter((a) => a.status === 'Late').length;
    const percentage = marked > 0 ? Math.round((present / marked) * 100) : 0;
    return { present, absent, late, marked, percentage };
  }, [weekQuery.data]);

  const goPrevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setMonthYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setMonthYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const disableNextMonth =
    monthYear > todayDate.getFullYear() ||
    (monthYear === todayDate.getFullYear() && month >= todayDate.getMonth());

  const calendarLoading =
    calendarQuery.isLoading || monthlyAttendanceQuery.isLoading;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance"
        subtitle="Monthly and weekly attendance records"
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {monthlySummaryQuery.isLoading ? (
          <Card>
            <Skeleton className="h-3 w-36" />
            <Skeleton className="mt-3 h-9 w-24" />
            <Skeleton className="mt-4 h-2 w-full rounded-full" />
          </Card>
        ) : (
          <ProgressCard
            title="Monthly Attendance Rate"
            percentage={monthlySummaryQuery.data?.percentage ?? 0}
            subtitle={`${MONTH_LABELS[month]} ${monthYear}`}
            color="#2563EB"
          />
        )}

        {yearlySummaryQuery.isLoading ? (
          <Card>
            <Skeleton className="h-3 w-44" />
            <Skeleton className="mt-3 h-9 w-24" />
            <Skeleton className="mt-4 h-2 w-full rounded-full" />
          </Card>
        ) : (
          <ProgressCard
            title="Academic Year Attendance Rate"
            percentage={yearlySummaryQuery.data?.percentage ?? 0}
            subtitle="Current Session"
            color="#10B981"
          />
        )}
      </div>

      {monthlySummaryQuery.isError || yearlySummaryQuery.isError ? (
        <Banner
          tone="warning"
          title="Couldn't load one of the attendance summaries"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={() => {
                void monthlySummaryQuery.refetch();
                void yearlySummaryQuery.refetch();
              }}
            >
              Retry
            </Button>
          }
        >
          {errorMessage(
            monthlySummaryQuery.error ?? yearlySummaryQuery.error,
            'Check your connection and try again.',
          )}
        </Banner>
      ) : null}

      {calendarLoading ? (
        <Card>
          <Skeleton className="h-4 w-48" />
          <Skeleton className="mx-auto mt-5 h-64 w-full max-w-md rounded-2xl" />
        </Card>
      ) : (
        <MonthlyAttendanceGrid
          year={monthYear}
          monthIndex={month}
          calendarDays={calendarQuery.data ?? []}
          attendance={monthlyAttendanceQuery.data ?? []}
          onPrevMonth={goPrevMonth}
          onNextMonth={goNextMonth}
          disableNext={disableNextMonth}
        />
      )}

      <section aria-labelledby="weekly-breakdown-heading" className="space-y-3">
        <h2
          id="weekly-breakdown-heading"
          className="text-base font-semibold text-primary"
        >
          Weekly Breakdown
        </h2>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => setWeekOffset((w) => w - 1)}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card text-label transition hover:bg-muted"
          >
            <ChevronLeft className="size-[18px]" aria-hidden="true" />
          </button>

          <div className="min-w-0 text-center">
            <p className="text-sm font-semibold text-primary">
              {formatRangeLabel(monday, saturday)}
            </p>
            {weekOffset === 0 ? (
              <p className="mt-0.5 text-xs font-medium text-accent">
                This week
              </p>
            ) : null}
          </div>

          <button
            type="button"
            aria-label="Next week"
            onClick={() => setWeekOffset((w) => w + 1)}
            disabled={weekOffset >= 0}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card text-label transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronRight className="size-[18px]" aria-hidden="true" />
          </button>
        </div>

        {weekQuery.isError ? (
          <Card>
            <ErrorState
              title="Couldn't load your attendance"
              subtitle="Check your connection and try again."
              onRetry={() => void weekQuery.refetch()}
            />
          </Card>
        ) : weekQuery.isLoading ? (
          <div className="space-y-3">
            <Card>
              <Skeleton className="h-3 w-32" />
              <Skeleton className="mt-3 h-14 w-28" />
            </Card>
            <div className="overflow-hidden rounded-2xl border border-muted bg-card">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between border-b border-muted px-4 py-3 last:border-b-0"
                >
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center rounded-2xl border border-[#BFDBFE] bg-accent-soft p-4 text-center">
              <p className="text-3xl font-bold text-accent-strong tabular-nums">
                {weekCounts.percentage}%
              </p>
              <p className="mt-1 text-sm text-accent">Attendance this period</p>
              {weekCounts.marked > 0 ? (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {weekCounts.present} present · {weekCounts.absent} absent ·{' '}
                  {weekCounts.late} late
                </p>
              ) : null}
            </div>

            {(weekQuery.data ?? []).length === 0 ? (
              <Card>
                <EmptyState
                  title="Nothing recorded this week"
                  subtitle="Attendance for these days hasn't been marked yet."
                />
              </Card>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-muted bg-card">
                {weekDays.map((day) => {
                  const key = toDayKey(day);
                  return (
                    <AttendanceRow
                      key={key}
                      date={day}
                      record={weekRecordByDate.get(key) ?? null}
                      dayType={weekCalendarByDate.get(key) ?? null}
                    />
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
