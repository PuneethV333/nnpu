import type { ReactNode } from 'react';
import {
  AlertCircle,
  Inbox,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react';
import { Skeleton } from '@/components/Skeleton';
import { cn } from '@/lib/cn';

export const CenteredLoader = ({
  label,
  className,
}: {
  label?: string;
  className?: string;
}) => (
  <div
    className={cn(
      'flex flex-col items-center justify-center py-16 text-center',
      className,
    )}
  >
    <RefreshCw
      className="size-6 animate-spin text-accent"
      aria-hidden="true"
    />
    {label ? (
      <p className="mt-3 text-sm text-subtle">{label}</p>
    ) : null}
  </div>
);

export const EmptyState = ({
  icon: Icon = Inbox,
  title,
  subtitle,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    <span
      aria-hidden="true"
      className="grid size-14 place-items-center rounded-full bg-muted text-subtle"
    >
      <Icon className="size-6" />
    </span>
    <p className="mt-4 text-base font-semibold text-label">{title}</p>
    {subtitle ? (
      <p className="mt-1 max-w-sm text-sm text-subtle">{subtitle}</p>
    ) : null}
    {action ? <div className="mt-4">{action}</div> : null}
  </div>
);

export const ErrorState = ({
  title = 'Something went wrong',
  subtitle = 'We couldn’t load this. Check your connection and try again.',
  onRetry,
}: {
  title?: string;
  subtitle?: string;
  onRetry?: () => void;
}) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    <span
      aria-hidden="true"
      className="grid size-14 place-items-center rounded-full bg-destructive-soft text-destructive"
    >
      <AlertCircle className="size-6" />
    </span>
    <p className="mt-4 text-base font-semibold text-label">{title}</p>
    <p className="mt-1 max-w-sm text-sm text-subtle">{subtitle}</p>
    {onRetry ? (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong"
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        Try again
      </button>
    ) : null}
  </div>
);

export const SkeletonRows = ({
  count = 5,
  className,
}: {
  count?: number;
  className?: string;
}) => (
  <div
    className={cn(
      'overflow-hidden rounded-2xl border border-muted bg-card',
      className,
    )}
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="flex items-center justify-between gap-4 border-b border-muted px-4 py-3.5 last:border-b-0"
      >
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="h-3.5 w-20" />
      </div>
    ))}
  </div>
);

export const SkeletonCards = ({
  count = 3,
  className,
}: {
  count?: number;
  className?: string;
}) => (
  <div className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-3', className)}>
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-2xl border border-muted bg-card p-4"
      >
        <Skeleton className="h-4 w-20 rounded-full" />
        <Skeleton className="mt-3 h-4 w-3/4" />
        <Skeleton className="mt-2 h-3 w-full" />
        <Skeleton className="mt-1.5 h-3 w-5/6" />
      </div>
    ))}
  </div>
);
