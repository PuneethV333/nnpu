import { Clock3 } from 'lucide-react';
import { useToday } from '@/hooks/useDashboard';
import { useTodaysTimetable } from '@/hooks/useTimeTable';
import { Banner, Card } from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import { SCHOOL_TIME_ZONE } from '@/lib/date';
import { cn } from '@/lib/cn';
import type { TimetableSlot } from '@/types/timeTable';

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Current time in the school's timezone, as minutes since midnight. */
const schoolNowMinutes = (): number => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SCHOOL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return read('hour') * 60 + read('minute');
};

const SlotRow = ({
  slot,
  highlightNow,
}: {
  slot: TimetableSlot;
  highlightNow: boolean;
}) => {
  if (slot.isBreak) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl bg-muted px-4 py-2.5 text-xs">
        <span className="font-semibold tracking-wide text-muted-foreground">
          {slot.label ?? 'Break'}
        </span>
        <span className="text-subtle">
          {slot.startTime} – {slot.endTime}
        </span>
      </div>
    );
  }

  const now = schoolNowMinutes();
  const active =
    highlightNow &&
    now >= toMinutes(slot.startTime) &&
    now < toMinutes(slot.endTime);

  return (
    <div
      className={cn(
        'flex items-stretch gap-3 rounded-2xl border p-4 transition-colors',
        active
          ? 'border-accent/30 bg-accent-soft'
          : 'border-muted bg-card',
      )}
    >
      <div className="flex w-12 shrink-0 flex-col justify-center text-xs">
        <span className="font-semibold text-label">{slot.startTime}</span>
        <span className="text-subtle">{slot.endTime}</span>
      </div>

      <div className="min-w-0 flex-1 border-l border-muted pl-3">
        {slot.options.length === 0 ? (
          <p className="text-sm text-subtle italic">Free period</p>
        ) : (
          <ul className="space-y-2">
            {slot.options.map((option, index) => {
              const place =
                [option.section, option.combination]
                  .filter(Boolean)
                  .join(' · ') || option.teacher;
              return (
                <li
                  key={`${option.subject}-${index}`}
                  className={index > 0 ? 'border-t border-muted pt-2' : undefined}
                >
                  <p className="text-[15px] font-semibold text-primary">
                    {option.subject}
                    {option.language ? ` (${option.language})` : ''}
                  </p>
                  {place ? (
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      {place}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {active ? (
        <span className="self-start rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-white">
          NOW
        </span>
      ) : null}
    </div>
  );
};

/**
 * Today's classes for a teacher, from `GET /time-table/todays` — the same read
 * as the app's teacher home. The server only returns periods the teacher
 * actually teaches, so a free period is never listed as a class.
 */
export const TodayClasses = () => {
  const timetableQuery = useTodaysTimetable();
  const todayQuery = useToday();

  const today = todayQuery.data;
  const dayType = today?.type ?? null;
  const isNonWorking = !!dayType && dayType !== 'Working';
  const slots = timetableQuery.data?.slots ?? [];

  return (
    <section aria-labelledby="today-classes-heading">
      <h2
        id="today-classes-heading"
        className="mb-3 text-base font-semibold text-primary"
      >
        Today&apos;s classes
      </h2>

      {isNonWorking ? (
        <Banner
          tone="warning"
          className="mb-3"
          title={`${dayType}${today?.label ? `: ${today.label}` : ''}`}
        />
      ) : null}

      {timetableQuery.isLoading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[74px] w-full rounded-2xl" />
          ))}
        </div>
      ) : timetableQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load today's classes"
            subtitle="Check your connection and try again."
            onRetry={() => void timetableQuery.refetch()}
          />
        </Card>
      ) : slots.length === 0 ? (
        <Card>
          <EmptyState
            icon={Clock3}
            title={
              isNonWorking ? 'Not a working day' : 'No classes scheduled today'
            }
            subtitle={
              isNonWorking
                ? today?.label ?? 'Enjoy the break.'
                : 'Periods you teach on today’s timetable will appear here.'
            }
          />
        </Card>
      ) : (
        <div className="space-y-2.5">
          {slots.map((slot) => (
            <SlotRow
              key={slot.periodId}
              slot={slot}
              highlightNow={dayType === 'Working'}
            />
          ))}
        </div>
      )}
    </section>
  );
};
