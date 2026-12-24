import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { eyebrowClass } from '@/lib/siteStyles';

type SectionHeadProps = {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  action?: { label: string; to: string };
  tone?: 'light' | 'dark';
  className?: string;
};

export const SectionHead = ({
  eyebrow,
  title,
  description,
  action,
  tone = 'light',
  className,
}: SectionHeadProps) => (
  <div
    className={cn(
      'flex flex-col gap-6 md:flex-row md:items-end md:justify-between',
      className,
    )}
  >
    <div className="max-w-2xl">
      <p className={cn(eyebrowClass, tone === 'dark' && 'text-accent-light')}>
        {eyebrow}
      </p>
      <h2
        className={cn(
          'mt-3 font-display text-4xl leading-[1.02] tracking-tight text-balance sm:text-5xl',
          tone === 'dark' ? 'text-white' : 'text-primary',
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            'mt-4 text-base leading-relaxed sm:text-lg',
            tone === 'dark' ? 'text-white/70' : 'text-muted-foreground',
          )}
        >
          {description}
        </p>
      )}
    </div>

    {action && (
      <Link
        to={action.to}
        className={cn(
          'group inline-flex shrink-0 items-center gap-1.5 self-start text-sm font-semibold transition-colors md:self-auto',
          tone === 'dark'
            ? 'text-white hover:text-white/80'
            : 'text-accent hover:text-accent-strong',
        )}
      >
        {action.label}
        <ArrowRight
          className="size-4 transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </Link>
    )}
  </div>
);
