import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { usePageMeta } from '@/hooks/usePageMeta';
import { cn } from '@/lib/cn';
import {
  buttonPrimaryClass,
  buttonSecondaryClass,
  containerClass,
  eyebrowClass,
} from '@/lib/siteStyles';

export default function NotFoundPage() {
  usePageMeta('Page not found');

  return (
    <section className="bg-background">
      <div className={cn(containerClass, 'flex flex-col items-start py-20 sm:py-28')}>
        <p className={eyebrowClass}>404</p>
        <h1 className="mt-4 max-w-2xl font-display text-5xl leading-[0.98] tracking-tight text-balance text-primary sm:text-6xl">
          That page isn’t on the timetable.
        </h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
          The link may be old, or the page may have moved. Try the home page, or
          head straight to programmes and admissions.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/" className={buttonPrimaryClass}>
            Back to home
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link to="/programmes" className={buttonSecondaryClass}>
            Programmes
          </Link>
          <Link to="/contact" className={buttonSecondaryClass}>
            Contact
          </Link>
        </div>
      </div>
    </section>
  );
}
