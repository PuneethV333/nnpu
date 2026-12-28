import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  getLeadingBlankCount,
  getMonthGrid,
  MONTH_LABELS,
  type DayCellStatus,
  type MonthGridCell,
} from '@/lib/date';
import { cn } from '@/lib/cn';

const STATUS_COLOR: Record<
  DayCellStatus,
  { bg: string; text: string; border?: string }
> = {
  Present: { bg: '#10B981', text: '#FFFFFF' },
  Absent: { bg: '#F43F5E', text: '#FFFFFF' },
  Late: { bg: '#F59E0B', text: '#FFFFFF' },
  Holiday: { bg: '#FEF3C7', text: '#B45309', border: '#FDE68A' },
  Weekend: { bg: '#FEF3C7', text: '#B45309', border: '#FDE68A' },
  Future: { bg: '#F9FAFB', text: '#D1D5DB' },
  NoData: { bg: '#FFFFFF', text: '#9CA3AF', border: '#E5E7EB' },
};

const LEGEND: { label: string; bg: string; border?: string }[] = [
  { label: 'Present', bg: '#10B981' },
  { label: 'Absent', bg: '#F43F5E' },
  { label: 'Late', bg: '#F59E0B' },
  { label: 'Holiday / Weekend', bg: '#FEF3C7', border: '#FDE68A' },
  { label: 'No record', bg: '#FFFFFF', border: '#E5E7EB' },
];

const STATUS_LABEL: Record<DayCellStatus, string> = {
  Present: 'Present',
  Absent: 'Absent',
  Late: 'Late',
  Holiday: 'Holiday',
  Weekend: 'Weekend',
  Future: 'Upcoming',
  NoData: 'No record',
};

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const COLUMNS = 7;

const buildWeeks = (
  year: number,
  monthIndex: number,
  cells: MonthGridCell[],
): (MonthGridCell | null)[][] => {
  const leading = getLeadingBlankCount(year, monthIndex);
  const slots: (MonthGridCell | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...cells,
  ];
  const weeks: (MonthGridCell | null)[][] = [];
  for (let i = 0; i < slots.length; i += COLUMNS) {
    const row = slots.slice(i, i + COLUMNS);
    while (row.length < COLUMNS) row.push(null);
    weeks.push(row);
  }
  return weeks;
};

export const MonthlyAttendanceGrid = ({
  year,
  monthIndex,
  calendarDays,
  attendance,
  onPrevMonth,
  onNextMonth,
  disableNext,
}: {
  year: number;
  monthIndex: number;
  calendarDays: { date: Date; type: string }[];
  attendance: { date: Date; status: string }[];
  onPrevMonth: () => void;
  onNextMonth: () => void;
  disableNext: boolean;
}) => {
  const cells = getMonthGrid(year, monthIndex, calendarDays, attendance);
  const weeks = buildWeeks(year, monthIndex, cells);

  return (
    <section className="rounded-2xl border border-muted bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <CalendarDays className="size-4 text-accent" aria-hidden="true" />
        <h2 className="text-base font-semibold text-primary">
          Monthly Attendance Grid
        </h2>
      </div>

      <div className="mt-3 flex items-center justify-center gap-6 border-b border-muted pb-3">
        <button
          type="button"
          aria-label="Previous month"
          onClick={onPrevMonth}
          className="grid size-9 place-items-center rounded-full text-label transition hover:bg-muted"
        >
          <ChevronLeft className="size-[18px]" aria-hidden="true" />
        </button>
        <p className="w-32 text-center text-sm font-semibold text-label">
          {MONTH_LABELS[monthIndex].slice(0, 3)} {year}
        </p>
        <button
          type="button"
          aria-label="Next month"
          onClick={onNextMonth}
          disabled={disableNext}
          className="grid size-9 place-items-center rounded-full text-label transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronRight className="size-[18px]" aria-hidden="true" />
        </button>
      </div>

      <div className="mx-auto mt-3 max-w-md">
        <div className="mb-2 grid grid-cols-7 gap-1.5 sm:gap-2">
          {WEEKDAY_LABELS.map((label, index) => (
            <span
              key={index}
              aria-hidden="true"
              className="text-center text-xs font-medium text-subtle"
            >
              {label}
            </span>
          ))}
        </div>

        <div className="space-y-1.5 sm:space-y-2">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {week.map((cell, colIndex) => {
                if (!cell) {
                  return (
                    <span
                      key={`blank-${weekIndex}-${colIndex}`}
                      aria-hidden="true"
                      className="aspect-square"
                    />
                  );
                }

                const colors = STATUS_COLOR[cell.status];
                return (
                  <span
                    key={cell.key}
                    title={`${cell.day} — ${STATUS_LABEL[cell.status]}`}
                    aria-label={`Day ${cell.day}: ${STATUS_LABEL[cell.status]}`}
                    className={cn(
                      'grid aspect-square place-items-center rounded-full text-xs font-semibold',
                    )}
                    style={{
                      backgroundColor: colors.bg,
                      color: colors.text,
                      border: colors.border
                        ? `1px solid ${colors.border}`
                        : undefined,
                    }}
                  >
                    {cell.day}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-muted pt-3 text-[11px] text-muted-foreground">
        {LEGEND.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full"
              style={{
                backgroundColor: item.bg,
                border: `1px solid ${item.border ?? item.bg}`,
              }}
            />
            {item.label}
          </span>
        ))}
      </div>
    </section>
  );
};
