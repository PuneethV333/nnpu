import { cn } from '@/lib/cn';
import type { StudentSummary } from '@/types/auth';

/**
 * One student's row in the marks sheet. View mode shows the recorded mark;
 * enter mode shows an input bounded by the assessment's max marks.
 */
export const MarkRow = ({
  student,
  value,
  readOnly,
  maxMarks,
  invalid = false,
  onChange,
}: {
  student: StudentSummary;
  value: string;
  readOnly: boolean;
  maxMarks: number;
  invalid?: boolean;
  onChange: (studentId: string, next: string) => void;
}) => {
  const label = student.name ?? student.id;

  return (
    <div className="flex items-center justify-between gap-3 border-b border-muted px-4 py-3 last:border-b-0">
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold text-label"
        >
          {label.charAt(0).toUpperCase()}
        </span>
        <p className="truncate text-[15px] font-medium text-primary">
          {label}
        </p>
      </div>

      {readOnly ? (
        value === '' ? (
          <span className="shrink-0 text-xs text-subtle">Not recorded</span>
        ) : (
          <span className="shrink-0 rounded-lg bg-muted px-2.5 py-1 text-sm font-semibold text-primary tabular-nums">
            {value}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              / {maxMarks}
            </span>
          </span>
        )
      ) : (
        <div className="flex shrink-0 items-center gap-1.5">
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={maxMarks}
            step="any"
            value={value}
            aria-label={`Marks for ${label}`}
            aria-invalid={invalid || undefined}
            placeholder="—"
            onChange={(event) => onChange(student.id, event.target.value)}
            className={cn(
              'h-10 w-20 rounded-xl border bg-field px-2.5 text-right text-sm font-semibold text-foreground tabular-nums transition placeholder:font-normal placeholder:text-subtle focus:border-accent focus:ring-[3px] focus:ring-accent/20 focus:outline-none',
              invalid ? 'border-destructive' : 'border-border',
            )}
          />
          <span className="text-xs text-muted-foreground">/ {maxMarks}</span>
        </div>
      )}
    </div>
  );
};
