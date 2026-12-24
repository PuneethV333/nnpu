import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { containerClass, eyebrowClass } from '@/lib/siteStyles';
import { Reveal } from '@/components/site/Reveal';

type PageHeroProps = {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
};

/** Opening band for interior pages: eyebrow, display headline, standing lede. */
export const PageHero = ({ eyebrow, title, description, children }: PageHeroProps) => (
  <section className="border-b border-border bg-card">
    <div className={cn(containerClass, 'py-12 sm:py-16 lg:py-20')}>
      <Reveal>
        <p className={eyebrowClass}>{eyebrow}</p>
        <h1 className="mt-4 max-w-4xl font-display text-5xl leading-[0.98] tracking-tight text-balance text-primary sm:text-6xl lg:text-7xl">
          {title}
        </h1>
        {description && (
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {description}
          </p>
        )}
        {children}
      </Reveal>
    </div>
  </section>
);
