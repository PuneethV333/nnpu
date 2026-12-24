import { useMemo, useState } from 'react';
import { CalendarList } from '@/components/site/CalendarList';
import { PageHero } from '@/components/site/PageHero';
import { Reveal } from '@/components/site/Reveal';
import {
  calendarEntries,
  calendarTypeLabels,
  type CalendarEntryType,
} from '@/data/college';
import { usePageMeta } from '@/hooks/usePageMeta';
import { cn } from '@/lib/cn';
import { containerClass } from '@/lib/siteStyles';

type Filter = 'all' | CalendarEntryType;

const filters: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'Everything' },
  { value: 'event', label: calendarTypeLabels.event },
  { value: 'exam', label: calendarTypeLabels.exam },
  { value: 'holiday', label: calendarTypeLabels.holiday },
];

export default function CalendarPage() {
  usePageMeta(
    'Academic calendar 2026–27',
    'Academic calendar for 2026–27 at New National PU College — term dates, unit tests, mid-terms, pre-boards, PU Board examinations, college events and holidays.',
  );

  const [filter, setFilter] = useState<Filter>('all');

  const counts = useMemo(() => {
    const base: Record<Filter, number> = {
      all: calendarEntries.length,
      event: 0,
      exam: 0,
      holiday: 0,
    };
    for (const entry of calendarEntries) base[entry.type] += 1;
    return base;
  }, []);

  const visible = useMemo(
    () =>
      filter === 'all'
        ? calendarEntries
        : calendarEntries.filter((entry) => entry.type === filter),
    [filter],
  );

  return (
    <>
      <PageHero
        eyebrow="Academic calendar 2026–27"
        title="The year, month by month."
        description="Term dates, examinations, college events and holidays for 2026–27 — the same calendar students and parents see in the NNPU Academy portal."
      />

      <section className="bg-background py-12 sm:py-16 lg:py-20">
        <div className={containerClass}>
          <Reveal>
            <div
              role="group"
              aria-label="Filter calendar entries"
              className="flex flex-wrap gap-2"
            >
              {filters.map((item) => {
                const active = filter === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(item.value)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                      active
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-card text-label hover:border-primary/25 hover:text-primary',
                    )}
                  >
                    {item.label}
                    <span
                      className={cn(
                        'text-xs font-medium tabular-nums',
                        active ? 'text-white/70' : 'text-muted-foreground',
                      )}
                    >
                      {counts[item.value]}
                    </span>
                  </button>
                );
              })}
            </div>
          </Reveal>

          <Reveal delay={100} className="mt-8">
            <CalendarList entries={visible} />
          </Reveal>

          <Reveal delay={140}>
            <p className="mt-8 max-w-2xl text-xs leading-relaxed text-muted-foreground">
              Dates follow the college calendar for 2026–27. Examination dates
              notified by the Department of Pre-University Education take
              precedence, and any change is announced on the NNPU Academy
              portal.
            </p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
