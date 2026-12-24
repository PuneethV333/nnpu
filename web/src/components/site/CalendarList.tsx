import { calendarTypeLabels, type CalendarEntry, type CalendarEntryType } from '@/data/college';
import { dayOfMonth, groupByMonth, shortWeekday } from '@/lib/calendar';
import { cn } from '@/lib/cn';

const typePillClass: Record<CalendarEntryType, string> = {
  event: 'bg-accent-soft text-accent-strong',
  exam: 'bg-primary text-white',
  holiday: 'bg-muted text-label',
};

/** Linear calendar — used for the home preview and the full year. */
export const CalendarList = ({
  entries,
  showMonths = true,
}: {
  entries: CalendarEntry[];
  showMonths?: boolean;
}) => {
  const groups = showMonths
    ? groupByMonth(entries)
    : [{ key: 'all', label: '', entries }];

  if (entries.length === 0) {
    return (
      <p className="rounded-3xl border border-border bg-card px-6 py-8 text-sm text-muted-foreground">
        Nothing is scheduled under this filter.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {groups.map((group) => (
        <section key={group.key} aria-label={group.label || undefined}>
          {showMonths && (
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h3 className="font-display text-2xl text-primary">{group.label}</h3>
              <span className="text-xs font-medium text-muted-foreground">
                {group.entries.length}{' '}
                {group.entries.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>
          )}
          <ul className="rounded-3xl border border-border bg-card px-4 sm:px-6">
            {group.entries.map((entry) => (
              <li
                key={`${entry.date}-${entry.title}`}
                className="flex items-center gap-4 border-b border-border py-4 last:border-b-0 sm:gap-5"
              >
                <div className="flex w-13 shrink-0 flex-col items-center rounded-2xl border border-border bg-background py-2">
                  <span className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                    {shortWeekday(entry.date)}
                  </span>
                  <span className="font-display text-2xl leading-none text-primary">
                    {dayOfMonth(entry.date)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug font-semibold text-primary sm:text-base">
                    {entry.title}
                  </p>
                  <span
                    className={cn(
                      'mt-1.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:hidden',
                      typePillClass[entry.type],
                    )}
                  >
                    {calendarTypeLabels[entry.type]}
                  </span>
                </div>

                <span
                  className={cn(
                    'hidden shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline-flex',
                    typePillClass[entry.type],
                  )}
                >
                  {calendarTypeLabels[entry.type]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
