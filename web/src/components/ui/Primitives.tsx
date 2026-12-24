import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  LoaderCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export const Card = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <div
    className={cn(
      'rounded-2xl border border-muted bg-card p-4 sm:p-5',
      className,
    )}
  >
    {children}
  </div>
);

export const SectionTitle = ({
  title,
  right,
  className,
}: {
  title: string;
  right?: ReactNode;
  className?: string;
}) => (
  <div
    className={cn(
      'mb-2 flex items-center justify-between gap-3',
      className,
    )}
  >
    <h2 className="text-base font-semibold text-primary">{title}</h2>
    {right}
  </div>
);

export const FieldLabel = ({
  children,
  htmlFor,
  className,
}: {
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) => (
  <label
    htmlFor={htmlFor}
    className={cn(
      'mb-1.5 block text-xs font-semibold tracking-wide text-subtle uppercase',
      className,
    )}
  >
    {children}
  </label>
);

export const inputClass =
  'h-12 w-full rounded-xl border border-border bg-field px-3.5 text-[15px] font-medium text-foreground transition placeholder:font-normal placeholder:text-subtle focus:border-accent focus:ring-[3px] focus:ring-accent/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive';

export const textareaClass =
  'min-h-28 w-full rounded-xl border border-border bg-field px-3.5 py-2.5 text-[15px] text-foreground transition placeholder:text-subtle focus:border-accent focus:ring-[3px] focus:ring-accent/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';

export const selectClass =
  'h-12 w-full rounded-xl border border-border bg-field px-3.5 text-[15px] font-medium text-foreground transition focus:border-accent focus:ring-[3px] focus:ring-accent/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';

export const Input = (props: InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} className={cn(inputClass, props.className)} />
);

export const Textarea = (
  props: TextareaHTMLAttributes<HTMLTextAreaElement>,
) => <textarea {...props} className={cn(textareaClass, props.className)} />;

export const Select = (
  props: SelectHTMLAttributes<HTMLSelectElement>,
) => <select {...props} className={cn(selectClass, props.className)} />;

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
type ButtonSize = 'md' | 'lg' | 'sm';

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary:
    'border-accent bg-accent text-white shadow-[0_6px_14px_rgba(37,99,235,0.25)] hover:bg-accent-strong disabled:shadow-none',
  secondary:
    'border-border bg-card text-label hover:bg-muted disabled:opacity-60',
  danger:
    'border-destructive bg-destructive text-white hover:bg-destructive-strong disabled:opacity-60',
  ghost:
    'border-transparent bg-transparent text-label hover:bg-muted disabled:opacity-60',
};

const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-11 px-4 text-sm',
  lg: 'h-[50px] px-5 text-[15px]',
};

export const Button = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  children,
  className,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: LucideIcon;
}) => (
  <button
    type="button"
    {...rest}
    disabled={disabled || loading}
    className={cn(
      'inline-flex items-center justify-center gap-2 rounded-xl border font-semibold transition disabled:cursor-not-allowed',
      BUTTON_VARIANT[variant],
      BUTTON_SIZE[size],
      className,
    )}
  >
    {loading ? (
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
    ) : Icon ? (
      <Icon className="size-4" aria-hidden="true" />
    ) : null}
    {children}
  </button>
);

export const IconButton = ({
  label,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    {...rest}
    className={cn(
      'grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card text-label transition hover:bg-muted disabled:opacity-50',
      className,
    )}
  >
    {children}
  </button>
);

export const Pill = ({
  label,
  color,
  className,
}: {
  label: string;
  color: string;
  className?: string;
}) => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold',
      className,
    )}
    style={{ backgroundColor: `${color}1A`, color }}
  >
    {label}
  </span>
);

const BANNER_TONE = {
  warning: {
    bg: '#FFFBEB',
    border: '#FDE68A',
    fg: '#92400E',
    Icon: AlertTriangle,
  },
  danger: {
    bg: '#FEF2F2',
    border: '#FECACA',
    fg: '#B91C1C',
    Icon: AlertCircle,
  },
  success: {
    bg: '#F0FDF4',
    border: '#BBF7D0',
    fg: '#166534',
    Icon: CheckCircle2,
  },
  info: {
    bg: '#EFF6FF',
    border: '#BFDBFE',
    fg: '#1D4ED8',
    Icon: Info,
  },
} as const;

export const Banner = ({
  tone,
  title,
  children,
  action,
  className,
}: {
  tone: keyof typeof BANNER_TONE;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) => {
  const palette = BANNER_TONE[tone];
  const Icon = palette.Icon;
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-xl border p-3 text-sm',
        className,
      )}
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        color: palette.fg,
      }}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? (
          <div className={cn('text-xs leading-5', title && 'mt-0.5')}>
            {children}
          </div>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
};

export const PageHeader = ({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) => (
  <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      <h1 className="text-2xl font-bold tracking-[-0.02em] text-primary sm:text-[28px]">
        {title}
      </h1>
      {subtitle ? (
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      ) : null}
    </div>
    {right ? <div className="shrink-0">{right}</div> : null}
  </header>
);

export const StatCard = ({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) => (
  <div className="rounded-2xl border border-muted bg-card px-4 py-3.5">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="mt-1 text-xl font-bold text-primary tabular-nums">{value}</p>
    {hint ? <p className="mt-0.5 text-xs text-subtle">{hint}</p> : null}
  </div>
);

export const PillTabs = <T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) => (
  <div className="flex flex-wrap gap-2" role="tablist">
    {options.map((o) => {
      const active = o.value === value;
      return (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-full border px-4 py-2 text-sm font-semibold transition',
            active
              ? 'border-accent bg-accent text-white'
              : 'border-border bg-card text-label hover:bg-muted',
          )}
        >
          {o.label}
        </button>
      );
    })}
  </div>
);

export function ChoiceChips<T>({
  options,
  value,
  onChange,
  disabled = false,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={`${String(option.value)}-${option.label}`}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
              active
                ? 'border-accent bg-accent text-white'
                : 'border-border bg-card text-label hover:bg-muted',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
