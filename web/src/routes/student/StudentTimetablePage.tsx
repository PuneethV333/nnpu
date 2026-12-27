import { useMemo, useState } from 'react';
import { CalendarOff, Clock, RefreshCw } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToday } from '@/hooks/useDashboard';
import { useGetTimeTable } from '@/hooks/useTimeTable';
import { TimetableSlotCard } from '@/components/timetable/TimetableSlotCard';
import { Banner, Button, Card, PageHeader } from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import {
  getSchoolToday,
  getWeekDays,
  getWeekRange,
  parseDayKey,
} from '@/lib/date';
import { errorStatus } from '@/lib/queryRetry';
import { cn } from '@/lib/cn';
import type { WeekDay } from '@/types/timeTable';

const DAYS: { value: WeekDay; short: string; full: string }[] = [
  { value: 'MONDAY', short: 'Mon', full: 'Monday' },
  { value: 'TUESDAY', short: 'Tue', full: 'Tuesday' },
  { value: 'WEDNESDAY', short: 'Wed', full: 'Wednesday' },
  { value: 'THURSDAY', short: 'Thu', full: 'Thursday' },
  { value: 'FRIDAY', short: 'Fri', full: 'Friday' },
  { value: 'SATURDAY', short: 'Sat', full: 'Saturday' },
];

const dayForDateKey = (dateKey: string): WeekDay | null => {
  const weekday = parseDayKey(dateKey).getDay();
  if (weekday === 0) return null;
  return DAYS[weekday - 1]?.value ?? null;
};

const TimetableSkeleton = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {DAYS.map((day) => (
        <Skeleton key={day.value} className="h-16 w-full rounded-2xl" />
      ))}
    </div>
    <div className="space-y-2.5">
      {[0, 1, 2, 3].map((i) => (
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
  </div>
);

export default function StudentTimetablePage() {
  usePageTitle('Timetable');

  const { user, role } = useAuth();
  const todayQuery = useToday();
  const timeTableQuery = useGetTimeTable();

  const todayKey = todayQuery.data?.date ?? getSchoolToday().key;
  const todayDate = useMemo(() => parseDayKey(todayKey), [todayKey]);
  const todayWeekDay = dayForDateKey(todayKey);
  const { monday } = getWeekRange(0, todayDate);
  const weekDates = getWeekDays(monday);

  const [selectedDay, setSelectedDay] = useState<WeekDay>(
    () => dayForDateKey(getSchoolToday().key) ?? 'MONDAY',
  );

  const selectedDayMeta = DAYS.find((d) => d.value === selectedDay);
  const dayData = timeTableQuery.data?.find((d) => d.day === selectedDay);
  const studentLanguage = user?.language ?? null;

  const slots = useMemo(
    () =>
      (dayData?.slots ?? []).map((slot) => ({
        ...slot,
        options: slot.options.filter(
          (opt) =>
            role !== 'Student' ||
            opt.language === null ||
            opt.language === studentLanguage,
        ),
      })),
    [dayData?.slots, role, studentLanguage],
  );

  const isNotFound = errorStatus(timeTableQuery.error) === 404;
  const isSunday = todayWeekDay === null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Timetable"
        subtitle={
          user?.section?.name
            ? `${user.section.name} · Weekly schedule`
            : role === 'Teacher'
              ? 'Your weekly classes'
              : 'Weekly schedule'
        }
      />

      {isSunday ? (
        <Banner tone="info" title="No classes today">
          The college does not run on Sundays. Pick a day below to see the
          week&apos;s schedule.
        </Banner>
      ) : null}

      {timeTableQuery.isLoading ? (
        <TimetableSkeleton />
      ) : timeTableQuery.isError ? (
        <Card>
          {isNotFound ? (
            <EmptyState
              icon={CalendarOff}
              title="Timetable isn't available yet"
              subtitle="Your section or combination may not be set up. Contact the college office if this continues."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RefreshCw}
                  onClick={() => void timeTableQuery.refetch()}
                >
                  Try again
                </Button>
              }
            />
          ) : (
            <ErrorState
              title="Couldn't load your timetable"
              subtitle="Check your connection and try again."
              onRetry={() => void timeTableQuery.refetch()}
            />
          )}
        </Card>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Day of the week"
            className="grid grid-cols-3 gap-2 sm:grid-cols-6"
          >
            {DAYS.map((day, index) => {
              const active = selectedDay === day.value;
              const isToday = todayWeekDay === day.value;
              const date = weekDates[index];

              return (
                <button
                  key={day.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => setSelectedDay(day.value)}
                  className={cn(
                    'relative flex flex-col items-center rounded-2xl border px-2 py-2.5 text-sm transition',
                    active
                      ? 'border-accent bg-accent text-white'
                      : 'border-border bg-card text-label hover:bg-muted',
                  )}
                >
                  <span className="font-semibold">{day.short}</span>
                  <span
                    className={cn(
                      'mt-0.5 text-[11px]',
                      active ? 'text-white/80' : 'text-subtle',
                    )}
                  >
                    {date
                      ? date.toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })
                      : day.full}
                  </span>
                  {isToday ? (
                    <span
                      aria-label="Today"
                      className={cn(
                        'mt-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wide uppercase',
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-accent-soft text-accent',
                      )}
                    >
                      Today
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <section
            aria-label={`${selectedDayMeta?.full ?? 'Day'} timetable`}
            className="space-y-2.5"
          >
            {slots.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Clock}
                  title={`No periods on ${selectedDayMeta?.full ?? 'this day'}`}
                  subtitle="The timetable for this day has not been set up yet."
                />
              </Card>
            ) : (
              slots.map((slot) => (
                <TimetableSlotCard
                  key={slot.periodId}
                  startTime={slot.startTime}
                  endTime={slot.endTime}
                  isBreak={slot.isBreak}
                  label={slot.label}
                  options={slot.options}
                  highlightCurrent={selectedDay === todayWeekDay}
                />
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
