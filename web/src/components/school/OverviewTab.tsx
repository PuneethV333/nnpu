import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Megaphone } from 'lucide-react';
import { useAdminDashboard } from '@/hooks/useDashboard';
import { useGetAllSections } from '@/hooks/useSections';
import { formatMoney } from '@/lib/money';
import { formatEventDate } from '@/lib/date';
import { DAY_TYPE_COLOR, dayTypeTint } from '@/lib/dayType';
import {
  comparePuYears,
  compareStreams,
  sectionPuLabel,
  sectionStreamLabel,
} from '@/lib/sectionLabels';
import { Card, SectionTitle } from '@/components/ui/Primitives';
import {
  EmptyState,
  ErrorState,
  SkeletonRows,
} from '@/components/ui/Feedback';

export const OverviewTab = () => {
  const { data: dashboard, isLoading, isError, refetch } = useAdminDashboard();
  const { data: sections, isLoading: sectionsLoading } = useGetAllSections();

  const events = useMemo(() => dashboard?.upcomingEvents ?? [], [dashboard]);

  const sectionGroups = useMemo(() => {
    const streams = new Map<string, Map<string, number>>();
    (sections ?? []).forEach((s) => {
      const stream = sectionStreamLabel(s.session);
      const years = streams.get(stream) ?? new Map<string, number>();
      years.set(s.className, (years.get(s.className) ?? 0) + 1);
      streams.set(stream, years);
    });

    return Array.from(streams.entries())
      .sort((a, b) => compareStreams(a[0], b[0]))
      .map(([stream, years]) => ({
        stream,
        years: Array.from(years.entries()).sort((a, b) =>
          comparePuYears(a[0], b[0]),
        ),
      }));
  }, [sections]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <SkeletonRows count={3} />
        <SkeletonRows count={2} />
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load college data"
        subtitle="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  }

  const pending = dashboard?.fees.pendingInvoices ?? 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">
            ATTENDANCE TODAY
          </p>
          <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
            {dashboard?.attendanceToday.percentage ?? 0}%
          </p>
          <p className="mt-0.5 text-xs text-subtle">
            {dashboard?.attendanceToday.marked ?? 0} of{' '}
            {dashboard?.attendanceToday.totalStudents ?? 0} students marked
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">
            OUTSTANDING FEES
          </p>
          <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
            {formatMoney(dashboard?.fees.amountPending ?? 0)}
          </p>
          <p className="mt-0.5 text-xs text-subtle">
            {pending} unpaid invoice{pending === 1 ? '' : 's'}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">
            TEACHERS
          </p>
          <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
            {dashboard?.totalTeachers ?? 0}
          </p>
          <p className="mt-0.5 text-xs text-subtle">active teacher accounts</p>
        </Card>
      </div>

      <section>
        <SectionTitle
          title="Sections"
          right={
            <span className="text-xs font-semibold text-muted-foreground tabular-nums">
              {sectionsLoading ? '--' : (sections?.length ?? 0)}
            </span>
          }
        />
        {sectionsLoading ? (
          <SkeletonRows count={3} />
        ) : !sections || sections.length === 0 ? (
          <Card>
            <EmptyState
              title="No sections created yet"
              subtitle="Sections appear once the college creates them."
            />
          </Card>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-muted bg-card">
            {sectionGroups.map(({ stream, years }, streamIdx) => (
              <div key={stream}>
                <div
                  className={
                    streamIdx > 0
                      ? 'border-t border-muted bg-surface px-4 py-2'
                      : 'bg-surface px-4 py-2'
                  }
                >
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                    {stream.toUpperCase()}
                  </p>
                </div>
                {years.map(([className, count], yearIdx) => (
                  <div
                    key={className}
                    className={
                      yearIdx !== years.length - 1
                        ? 'flex items-center justify-between border-b border-muted px-4 py-3'
                        : 'flex items-center justify-between px-4 py-3'
                    }
                  >
                    <p className="text-[15px] font-medium text-primary">
                      {sectionPuLabel(className)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {count} section{count > 1 ? 's' : ''}
                    </p>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle title="Shortcuts" />
        <Link
          to="/announcements"
          className="flex items-center gap-3 rounded-2xl border border-muted bg-card px-4 py-4 text-[15px] font-medium text-label transition hover:bg-muted"
        >
          <Megaphone className="size-[18px] text-label" aria-hidden="true" />
          <span className="flex-1">Post or manage announcements</span>
          <ChevronRight className="size-[18px] text-subtle" aria-hidden="true" />
        </Link>
      </section>

      {events.length > 0 ? (
        <section>
          <SectionTitle title="Upcoming Events" />
          <div className="overflow-hidden rounded-2xl border border-muted bg-card">
            {events.map((event, idx) => (
              <div
                key={`${event.date.toISOString()}-${idx}`}
                className={
                  idx !== events.length - 1
                    ? 'flex items-center justify-between gap-3 border-b border-muted px-4 py-3'
                    : 'flex items-center justify-between gap-3 px-4 py-3'
                }
              >
                <p className="min-w-0 flex-1 truncate text-[15px] font-medium text-primary">
                  {event.label ?? event.type}
                </p>
                <p className="shrink-0 text-xs text-subtle">
                  {formatEventDate(event.date)}
                </p>
                <span
                  className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: dayTypeTint(event.type),
                    color: DAY_TYPE_COLOR[event.type],
                  }}
                >
                  {event.type}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
