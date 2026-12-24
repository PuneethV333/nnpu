import type { TimetableSlot } from '@/types/timeTable';
import { cn } from '@/lib/cn';

export type TimeTableSlotPreview = Pick<
  TimetableSlot,
  'startTime' | 'endTime' | 'isBreak' | 'label' | 'options'
>;

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const isCurrentPeriod = (start: string, end: string): boolean => {
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  return nowMins >= toMinutes(start) && nowMins < toMinutes(end);
};

/**
 * One timetable slot: a quiet break strip, or a card listing the subject(s)
 * for that period. Mirrors `app/components/home/TimeTable.tsx`.
 */
export const TimetableSlotCard = ({
  startTime,
  endTime,
  isBreak,
  label,
  options,
  highlightCurrent = true,
}: TimeTableSlotPreview & { highlightCurrent?: boolean }) => {
  if (isBreak) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl bg-muted py-2.5">
        <span className="text-xs font-semibold tracking-wide text-muted-foreground">
          {label ?? 'Break'}
        </span>
        <span className="text-xs text-subtle tabular-nums">
          {startTime} - {endTime}
        </span>
      </div>
    );
  }

  const active = highlightCurrent && isCurrentPeriod(startTime, endTime);

  return (
    <div
      className={cn(
        'relative flex gap-3 rounded-2xl border p-4 transition',
        active ? 'border-accent/30 bg-accent-soft' : 'border-muted bg-card',
      )}
    >
      {active ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-3 left-0 w-1 rounded-full bg-accent"
        />
      ) : null}

      <div className="w-14 shrink-0">
        <p className="text-xs font-medium text-muted-foreground tabular-nums">
          {startTime}
        </p>
        <p className="text-xs text-subtle tabular-nums">{endTime}</p>
      </div>

      <div className="min-w-0 flex-1 border-l border-muted pl-3">
        {options.length === 0 ? (
          <p className="text-sm text-subtle italic">Free period</p>
        ) : (
          options.map((opt, idx) => (
            <div
              key={`${opt.subject}-${opt.language ?? 'all'}-${idx}`}
              className={
                idx > 0 ? 'mt-2 border-t border-muted pt-2' : undefined
              }
            >
              <p className="text-[15px] font-semibold text-primary">
                {opt.subject}
                {opt.language ? ` (${opt.language})` : ''}
              </p>
              {opt.section || opt.teacher ? (
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {opt.section ?? opt.teacher}
                </p>
              ) : null}
            </div>
          ))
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
