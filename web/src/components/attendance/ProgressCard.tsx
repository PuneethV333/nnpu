import { cn } from '@/lib/cn';

/**
 * Percentage card shared by the student home and attendance screens.
 * Mirrors `app/components/attendance-page/ProgressCard.tsx`.
 */
export const ProgressCard = ({
  title,
  percentage,
  subtitle,
  color,
  className,
}: {
  title: string;
  percentage: number;
  subtitle: string;
  color: string;
  className?: string;
}) => {
  const clamped = Math.min(100, Math.max(0, percentage));

  return (
    <div
      className={cn(
        'rounded-2xl border border-muted bg-card p-4 sm:p-5',
        className,
      )}
    >
      <p className="text-xs font-semibold tracking-wide text-subtle uppercase">
        {title}
      </p>
      <div className="mt-1 flex flex-wrap items-baseline gap-2">
        <p className="text-3xl font-extrabold text-primary tabular-nums">
          {percentage}%
        </p>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div
          className="h-full rounded-full transition-[width]"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};
