import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  IndianRupee,
  Search,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useStudentPerformance,
  useStudentPerformanceRoster,
} from '@/hooks/useStudentPerformance';
import {
  Card,
  PageHeader,
  inputClass,
} from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import { errorMessage } from '@/lib/errorMessage';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/cn';
import type {
  StudentPerformance,
  StudentPerformanceRosterStudent,
  StudentPerformanceStatus,
} from '@/types/studentPerformance';

const STATUS_STYLE: Record<
  StudentPerformanceStatus,
  { bg: string; border: string; text: string; dot: string }
> = {
  ON_TRACK: {
    bg: '#F0FDF4',
    border: '#BBF7D0',
    text: '#166534',
    dot: '#16A34A',
  },
  WATCH: {
    bg: '#FFFBEB',
    border: '#FDE68A',
    text: '#92400E',
    dot: '#D97706',
  },
  NEEDS_HELP: {
    bg: '#FEF2F2',
    border: '#FECACA',
    text: '#B91C1C',
    dot: '#DC2626',
  },
};

const FEES_STATUS_LABEL: Record<
  StudentPerformance['fees']['status'],
  string
> = {
  Paid: 'Paid',
  Partial: 'Partially paid',
  Pending: 'Pending',
  NoInvoices: 'No invoices',
};

const deltaTone = (delta: number | null) => {
  if (delta === null) return 'text-muted-foreground';
  if (delta > 0) return 'text-[#166534]';
  if (delta < 0) return 'text-[#B91C1C]';
  return 'text-muted-foreground';
};

const formatDelta = (delta: number | null): string => {
  if (delta === null) return '—';
  const rounded = Number(delta.toFixed(1));
  return `${rounded > 0 ? '+' : ''}${rounded} pts`;
};

const StatusBadge = ({ status, label }: { status: StudentPerformanceStatus; label: string }) => {
  const palette = STATUS_STYLE[status];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold"
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        color: palette.text,
      }}
    >
      <span
        aria-hidden="true"
        className="size-2 rounded-full"
        style={{ backgroundColor: palette.dot }}
      />
      {label}
    </span>
  );
};

const MetricCard = ({
  label,
  value,
  hint,
  icon: Icon,
  iconColor,
  iconBg,
}: {
  label: string;
  value: string;
  hint: ReactNode;
  icon: typeof CalendarDays;
  iconColor: string;
  iconBg: string;
}) => (
  <div className="rounded-2xl border border-muted bg-card p-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1.5 text-[26px] leading-none font-bold tracking-[-0.02em] text-primary tabular-nums">
          {value}
        </p>
      </div>
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-xl"
        style={{ backgroundColor: iconBg, color: iconColor }}
      >
        <Icon className="size-[18px]" />
      </span>
    </div>
    <div className="mt-3 text-xs leading-5 text-muted-foreground">{hint}</div>
  </div>
);

const StudentPicker = ({
  students,
  sections,
  search,
  onSearch,
  sectionId,
  onSection,
  selectedAuthId,
  onSelect,
  loading,
}: {
  students: StudentPerformanceRosterStudent[];
  sections: { id: string; name: string; className: string; academicYearLabel: string }[];
  search: string;
  onSearch: (value: string) => void;
  sectionId: string;
  onSection: (value: string) => void;
  selectedAuthId: string;
  onSelect: (authId: string) => void;
  loading: boolean;
}) => (
  <Card className="p-4 sm:p-5">
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="relative w-full lg:max-w-sm">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle"
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search by name or ID"
          aria-label="Search students by name or ID"
          className={cn(inputClass, 'h-11 pr-3.5 pl-10')}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {loading
          ? 'Loading students…'
          : `${students.length} student${students.length === 1 ? '' : 's'}`}
      </p>
    </div>

    <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter by section">
      <button
        type="button"
        role="tab"
        aria-selected={sectionId === ''}
        onClick={() => onSection('')}
        className={cn(
          'rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition',
          sectionId === ''
            ? 'border-accent bg-accent text-white'
            : 'border-border bg-card text-label hover:bg-muted',
        )}
      >
        All sections
      </button>
      {sections.map((section) => {
        const active = section.id === sectionId;
        return (
          <button
            key={section.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSection(section.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition',
              active
                ? 'border-accent bg-accent text-white'
                : 'border-border bg-card text-label hover:bg-muted',
            )}
          >
            {section.name}
            <span
              className={cn(
                'text-[10px] font-medium',
                active ? 'text-blue-100' : 'text-subtle',
              )}
            >
              {section.academicYearLabel}
            </span>
          </button>
        );
      })}
    </div>

    <div className="mt-4 grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
      {students.map((student) => {
        const active = student.authId === selectedAuthId;
        return (
          <button
            key={student.id}
            type="button"
            onClick={() => onSelect(student.authId)}
            className={cn(
              'rounded-xl border px-3.5 py-2.5 text-left transition',
              active
                ? 'border-accent bg-accent-soft ring-1 ring-accent/30'
                : 'border-muted bg-surface hover:border-border hover:bg-muted/60',
            )}
          >
            <p className="flex items-center justify-between gap-2">
              <span className="truncate text-[13px] font-semibold text-primary">
                {student.name}
              </span>
              {active ? (
                <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-white">
                  SELECTED
                </span>
              ) : null}
            </p>
            <p className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="truncate font-mono">{student.authId}</span>
              <span className="shrink-0">
                {student.sectionName}
                {student.className ? ` · ${student.className}` : ''}
              </span>
            </p>
          </button>
        );
      })}
      {!loading && students.length === 0 ? (
        <p className="col-span-full py-6 text-center text-sm text-muted-foreground">
          No students match that search.
        </p>
      ) : null}
    </div>
  </Card>
);

const SubjectsCard = ({
  subjects,
}: {
  subjects: StudentPerformance['marks']['subjects'];
}) => (
  <Card>
    <div className="flex items-center gap-2">
      <BarChart3 className="size-[18px] text-accent" aria-hidden="true" />
      <h2 className="text-base font-semibold text-primary">
        Subjects compared with class average
      </h2>
    </div>

    {subjects.length === 0 ? (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No subject marks recorded yet.
      </p>
    ) : (
      <>
        <div className="mt-4 space-y-4">
          {subjects.map((subject) => {
            const studentPct = subject.studentPercentage;
            const avgPct = subject.classAveragePercentage;
            return (
              <div key={subject.subjectId}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-[13px] font-semibold text-label">
                    {subject.subjectName}
                  </p>
                  <span
                    className={cn(
                      'shrink-0 text-xs font-bold tabular-nums',
                      deltaTone(subject.delta),
                    )}
                  >
                    {formatDelta(subject.delta)}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="relative h-2 flex-1 rounded-full bg-muted">
                    {studentPct !== null ? (
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-accent"
                        style={{
                          width: `${Math.max(0, Math.min(100, studentPct))}%`,
                        }}
                      />
                    ) : null}
                    {avgPct !== null ? (
                      <div
                        aria-hidden="true"
                        title={`Class average ${avgPct}%`}
                        className="absolute -top-1.5 h-5 w-[2px] rounded-full bg-label"
                        style={{
                          left: `${Math.max(0, Math.min(100, avgPct))}%`,
                        }}
                      />
                    ) : null}
                  </div>
                  <p className="w-32 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums">
                    <span className="font-bold text-primary">
                      {studentPct === null ? '—' : `${studentPct}%`}
                    </span>{' '}
                    vs {avgPct === null ? '—' : `${avgPct}%`} avg
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex items-center gap-4 border-t border-muted pt-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-4 rounded-full bg-accent" />
            Student
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-[2px] rounded-full bg-label" />
            Class average
          </span>
        </div>
      </>
    )}
  </Card>
);

const TrendCard = ({ trend }: { trend: StudentPerformance['marks']['trend'] }) => {
  const maxHeight = 132;

  return (
    <Card>
      <div className="flex items-center gap-2">
        <TrendingUp className="size-[18px] text-accent" aria-hidden="true" />
        <h2 className="text-base font-semibold text-primary">
          Test average trend
        </h2>
      </div>

      {trend.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No tests recorded yet.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto pb-1">
          <div
            className="relative flex min-w-full items-end gap-3 px-1"
            style={{ height: maxHeight + 74 }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border"
              style={{ height: maxHeight }}
            >
              <span className="absolute -top-1 right-0 text-[10px] text-subtle">
                100%
              </span>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-[50%] border-t border-dashed border-muted"
              style={{ marginTop: maxHeight / 4 }}
            >
              <span className="absolute -top-3 right-0 text-[10px] text-subtle">
                50%
              </span>
            </div>

            {trend.map((point, index) => {
              const height = Math.max(
                3,
                (Math.max(0, Math.min(100, point.percentage)) / 100) * maxHeight,
              );
              const previous = index > 0 ? trend[index - 1].percentage : null;
              const improved =
                previous === null ? null : point.percentage >= previous;
              return (
                <div
                  key={point.assessmentId}
                  className="relative flex min-w-14 flex-1 flex-col items-center"
                  style={{ height: maxHeight + 74 }}
                >
                  <div
                    className="flex w-full flex-1 items-end justify-center"
                    style={{ height: maxHeight }}
                  >
                    <div
                      className={cn(
                        'relative flex w-8 flex-col items-center rounded-t-md',
                        improved === false ? 'bg-[#F59E0B]' : 'bg-accent',
                      )}
                      style={{ height }}
                      title={`${point.assessmentName} · ${point.subjectName}: ${point.marksObtained}/${point.maxMarks} (${point.percentage}%)`}
                    >
                      <span className="absolute -top-5 text-[11px] font-bold whitespace-nowrap text-primary tabular-nums">
                        {point.percentage}%
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-2 w-full text-center text-[10px] leading-tight text-muted-foreground">
                    {point.assessmentName}
                  </p>
                  <p className="mt-0.5 line-clamp-1 w-full text-center text-[10px] text-subtle">
                    {point.subjectName}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
};

const MonthlyAttendanceCard = ({
  attendance,
}: {
  attendance: StudentPerformance['attendance'];
}) => {
  const maxHeight = 118;
  const hasMarkedMonths = attendance.monthly.some((month) => month.marked > 0);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-[18px] text-accent" aria-hidden="true" />
          <h2 className="text-base font-semibold text-primary">
            Monthly attendance
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Required {attendance.requiredPercentage}% · late counts as present
        </p>
      </div>

      {attendance.monthly.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No academic year window to chart yet.
        </p>
      ) : (
        <>
          <div className="mt-5 overflow-x-auto pb-1">
            <div className="relative flex min-w-full items-end gap-3 px-1">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-[27%] z-10 border-t border-dashed border-[#FCA5A5]"
              >
                <span className="absolute -top-4 right-0 rounded bg-white px-1 text-[10px] font-semibold text-[#B91C1C]">
                  {attendance.requiredPercentage}%
                </span>
              </div>
              {attendance.monthly.map((month) => {
                const height =
                  month.marked > 0
                    ? Math.max(
                        3,
                        (Math.min(100, month.percentage) / 100) * maxHeight,
                      )
                    : 3;
                return (
                  <div
                    key={month.month}
                    className={cn(
                      'flex min-w-14 flex-1 flex-col items-center rounded-xl px-1 pt-2 pb-1',
                      month.belowRequired && 'bg-[#FEF2F2]',
                    )}
                  >
                    <div
                      className="flex w-full items-end justify-center"
                      style={{ height: maxHeight }}
                    >
                      <div
                        className={cn(
                          'relative flex w-9 flex-col items-center rounded-t-md',
                          month.marked === 0
                            ? 'bg-border'
                            : month.belowRequired
                              ? 'bg-[#DC2626]'
                              : 'bg-[#16A34A]',
                        )}
                        style={{ height }}
                        title={
                          month.marked === 0
                            ? `${month.label}: no days marked`
                            : `${month.label}: ${month.percentage}% (${month.present} present, ${month.absent} absent, ${month.late} late)`
                        }
                      >
                        <span
                          className={cn(
                            'absolute -top-5 text-[11px] font-bold whitespace-nowrap tabular-nums',
                            month.belowRequired
                              ? 'text-[#B91C1C]'
                              : month.marked === 0
                                ? 'text-subtle'
                                : 'text-primary',
                          )}
                        >
                          {month.marked === 0 ? '—' : `${month.percentage}%`}
                        </span>
                      </div>
                    </div>
                    <p
                      className={cn(
                        'mt-2 text-xs font-semibold',
                        month.belowRequired
                          ? 'text-[#B91C1C]'
                          : 'text-muted-foreground',
                      )}
                    >
                      {month.label}
                    </p>
                    <p className="mt-0.5 text-[10px] text-subtle tabular-nums">
                      {month.marked === 0
                        ? 'No data'
                        : `${month.present + month.late}/${month.marked}`}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {hasMarkedMonths
              ? 'Red bars mark months below the attendance requirement.'
              : 'Attendance has not been marked yet this academic year.'}
          </p>
        </>
      )}
    </Card>
  );
};

const AttentionCard = ({
  items,
}: {
  items: StudentPerformance['attention'];
}) => (
  <Card>
    <div className="flex items-center gap-2">
      <AlertTriangle className="size-[18px] text-warning" aria-hidden="true" />
      <h2 className="text-base font-semibold text-primary">
        What needs attention
      </h2>
    </div>

    {items.length === 0 ? (
      <div className="flex flex-col items-center py-8 text-center">
        <span className="grid size-11 place-items-center rounded-full bg-[#F0FDF4] text-[#16A34A]">
          <CheckCircle2 className="size-5" aria-hidden="true" />
        </span>
        <p className="mt-3 text-sm font-semibold text-label">
          No concerns right now.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Attendance, marks and fees all look healthy.
        </p>
      </div>
    ) : (
      <ul className="mt-4 space-y-3">
        {items.map((item, index) => {
          const critical = item.severity === 'critical';
          return (
            <li
              key={`${item.type}-${item.title}-${index}`}
              className="flex items-start gap-3 rounded-xl border p-3"
              style={{
                backgroundColor: critical ? '#FEF2F2' : '#FFFBEB',
                borderColor: critical ? '#FECACA' : '#FDE68A',
              }}
            >
              <span
                className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-white"
                style={{ color: critical ? '#B91C1C' : '#B45309' }}
              >
                {critical ? (
                  <AlertCircle className="size-4" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="size-4" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className="text-[13px] font-bold"
                  style={{ color: critical ? '#991B1B' : '#92400E' }}
                >
                  {item.title}
                </p>
                <p
                  className="mt-0.5 text-xs leading-5"
                  style={{ color: critical ? '#B91C1C' : '#92400E' }}
                >
                  {item.message}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </Card>
);

const PerformanceSkeleton = () => (
  <div className="space-y-4">
    <Card>
      <div className="flex items-center gap-4">
        <Skeleton className="size-14 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3 w-72" />
        </div>
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
    </Card>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-2xl border border-muted bg-card p-4"
        >
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-3 h-7 w-24" />
          <Skeleton className="mt-3 h-3 w-32" />
        </div>
      ))}
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      {[0, 1].map((i) => (
        <div key={i} className="rounded-2xl border border-muted bg-card p-5">
          <Skeleton className="h-4 w-44" />
          <div className="mt-5 space-y-4">
            {[0, 1, 2].map((j) => (
              <div key={j}>
                <Skeleton className="h-3 w-28" />
                <Skeleton className="mt-2 h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);

const StudentHeader = ({
  data,
  source,
}: {
  data: StudentPerformance;
  source: 'redis' | 'db';
}) => {
  const { student } = data;
  const initial = student.name.charAt(0).toUpperCase();
  const meta = [
    student.section
      ? `${student.section.name} · ${student.section.className} · ${student.section.academicYearLabel}`
      : 'No section',
    student.combination
      ? `${student.combination.code} · ${student.combination.name}`
      : 'No combination',
    student.language ? `${student.language}` : null,
  ].filter((value): value is string => value !== null);

  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          {student.profilePic ? (
            <img
              src={student.profilePic}
              alt=""
              className="size-14 shrink-0 rounded-full border border-border object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-14 shrink-0 place-items-center rounded-full bg-accent/10 text-xl font-bold text-accent"
            >
              {initial}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold tracking-[-0.01em] text-primary">
                {student.name}
              </h2>
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-label">
                {student.authId}
              </span>
              {!student.isActive ? (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                  INACTIVE
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {meta.map((item, index) => (
                <span key={item} className="inline-flex items-center gap-2">
                  {index > 0 ? (
                    <span aria-hidden="true" className="text-subtle">
                      •
                    </span>
                  ) : null}
                  {item}
                </span>
              ))}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
          <StatusBadge status={data.status} label={data.statusLabel} />
          <p className="text-[10px] text-subtle">
            {source === 'redis' ? 'Served from cache' : 'Freshly computed'} · cached 5 min
          </p>
        </div>
      </div>
    </Card>
  );
};

export default function StudentPerformancePage() {
  usePageTitle('Student performance');

  const rosterQuery = useStudentPerformanceRoster();
  const [search, setSearch] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [pickedAuthId, setPickedAuthId] = useState('');

  const roster = rosterQuery.data;
  const sections = useMemo(() => roster?.sections ?? [], [roster]);
  const allStudents = useMemo(() => roster?.students ?? [], [roster]);

  const filteredStudents = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return allStudents.filter((student) => {
      if (sectionId && student.sectionId !== sectionId) return false;
      if (!needle) return true;
      return (
        student.name.toLowerCase().includes(needle) ||
        student.authId.toLowerCase().includes(needle)
      );
    });
  }, [allStudents, search, sectionId]);

  const selectedStudent =
    filteredStudents.find((student) => student.authId === pickedAuthId) ??
    filteredStudents[0] ??
    null;
  const selectedAuthId = selectedStudent?.authId ?? '';

  const detailQuery = useStudentPerformance(selectedAuthId);
  const detail = detailQuery.data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Student performance"
        subtitle="Attendance, marks, rank, fees and attention signals for one student — looked up by college ID."
      />

      {rosterQuery.isLoading ? (
        <Card>
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-full max-w-sm rounded-xl" />
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="mt-4 flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-8 w-28 rounded-full" />
            ))}
          </div>
        </Card>
      ) : rosterQuery.isError ? (
        <Card>
          <EmptyState
            icon={Users}
            title="Couldn't load students"
            subtitle={errorMessage(
              rosterQuery.error,
              'Check your connection and try again.',
            )}
            action={
              <button
                type="button"
                onClick={() => void rosterQuery.refetch()}
                className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-label hover:bg-muted"
              >
                Try again
              </button>
            }
          />
        </Card>
      ) : (
        <StudentPicker
          students={filteredStudents}
          sections={sections}
          search={search}
          onSearch={setSearch}
          sectionId={sectionId}
          onSection={setSectionId}
          selectedAuthId={selectedAuthId}
          onSelect={setPickedAuthId}
          loading={false}
        />
      )}

      {!rosterQuery.isLoading && !rosterQuery.isError && allStudents.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title="No active students yet"
            subtitle="Students appear here once they have accounts in a section."
          />
        </Card>
      ) : null}

      {selectedAuthId ? (
        detailQuery.isLoading ? (
          <PerformanceSkeleton />
        ) : detailQuery.isError ? (
          <Card>
            <EmptyState
              icon={AlertCircle}
              title="Couldn't load this student"
              subtitle={errorMessage(
                detailQuery.error,
                'Check your connection and try again.',
              )}
              action={
                <button
                  type="button"
                  onClick={() => void detailQuery.refetch()}
                  className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-label hover:bg-muted"
                >
                  Try again
                </button>
              }
            />
          </Card>
        ) : detail ? (
          <div className="space-y-4">
            <StudentHeader data={detail.data} source={detail.source} />

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Attendance"
                value={`${detail.data.attendance.percentage}%`}
                icon={CalendarDays}
                iconColor={
                  detail.data.attendance.percentage <
                  detail.data.attendance.requiredPercentage
                    ? '#B91C1C'
                    : '#166534'
                }
                iconBg={
                  detail.data.attendance.percentage <
                  detail.data.attendance.requiredPercentage
                    ? '#FEE2E2'
                    : '#DCFCE7'
                }
                hint={
                  detail.data.attendance.marked === 0
                    ? `Required ${detail.data.attendance.requiredPercentage}% · no days marked yet`
                    : `${detail.data.attendance.present + detail.data.attendance.late} of ${detail.data.attendance.marked} days present · ${detail.data.attendance.late} late counted present`
                }
              />
              <MetricCard
                label="Average marks"
                value={`${detail.data.marks.averagePercentage}%`}
                icon={BarChart3}
                iconColor="#1D4ED8"
                iconBg="#DBEAFE"
                hint={
                  detail.data.marks.lastTest ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span className="truncate">
                        {detail.data.marks.lastTest.assessmentName} (
                        {detail.data.marks.lastTest.subjectName}):{' '}
                        {detail.data.marks.lastTest.percentage}%
                      </span>
                      {detail.data.marks.lastTest.delta !== null ? (
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center gap-0.5 font-bold',
                            deltaTone(detail.data.marks.lastTest.delta),
                          )}
                        >
                          {detail.data.marks.lastTest.delta >= 0 ? (
                            <TrendingUp className="size-3" aria-hidden="true" />
                          ) : (
                            <TrendingDown
                              className="size-3"
                              aria-hidden="true"
                            />
                          )}
                          {formatDelta(detail.data.marks.lastTest.delta)} vs
                          previous test
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    `Across ${detail.data.marks.gradedCount} assessment${
                      detail.data.marks.gradedCount === 1 ? '' : 's'
                    }`
                  )
                }
              />
              <MetricCard
                label="Section rank"
                value={
                  detail.data.marks.sectionRank.rank === null
                    ? '—'
                    : `${detail.data.marks.sectionRank.rank} of ${detail.data.marks.sectionRank.totalStudents}`
                }
                icon={Trophy}
                iconColor="#B45309"
                iconBg="#FEF3C7"
                hint={
                  detail.data.marks.sectionRank.rank === null
                    ? 'No section rank available'
                    : `${detail.data.marks.sectionRank.totalMarks} total marks in ${detail.data.student.section?.name ?? 'this section'} · ranked by total marks`
                }
              />
              <MetricCard
                label="Fees due"
                value={formatMoney(detail.data.fees.dueAmount)}
                icon={IndianRupee}
                iconColor={
                  detail.data.fees.dueAmount > 0 ? '#B91C1C' : '#166534'
                }
                iconBg={
                  detail.data.fees.dueAmount > 0 ? '#FEE2E2' : '#DCFCE7'
                }
                hint={
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor:
                          detail.data.fees.dueAmount > 0
                            ? detail.data.fees.overdue
                              ? '#FEE2E2'
                              : '#FEF3C7'
                            : '#DCFCE7',
                        color:
                          detail.data.fees.dueAmount > 0
                            ? detail.data.fees.overdue
                              ? '#B91C1C'
                              : '#B45309'
                            : '#166534',
                      }}
                    >
                      {detail.data.fees.overdue
                        ? 'OVERDUE'
                        : FEES_STATUS_LABEL[detail.data.fees.status].toUpperCase()}
                    </span>
                    <span>
                      Paid {formatMoney(detail.data.fees.paidAmount)} of{' '}
                      {formatMoney(detail.data.fees.totalAmount)}
                      {detail.data.fees.nextDueDate
                        ? ` · next due ${detail.data.fees.nextDueDate}`
                        : ''}
                    </span>
                  </span>
                }
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <SubjectsCard subjects={detail.data.marks.subjects} />
              <TrendCard trend={detail.data.marks.trend} />
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
              <MonthlyAttendanceCard attendance={detail.data.attendance} />
              <AttentionCard items={detail.data.attention} />
            </div>
          </div>
        ) : null
      ) : null}
    </div>
  );
}
