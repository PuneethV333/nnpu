import { college } from '@/data/college';
import { cn } from '@/lib/cn';
import { containerClass } from '@/lib/siteStyles';

/** The crest's motto, given room: Kannada first, English underneath. */
export const MottoBand = () => (
  <section className="border-y border-border bg-background">
    <div className={cn(containerClass, 'py-10 text-center sm:py-12')}>
      <p className="font-kannada text-2xl leading-relaxed text-primary sm:text-3xl">
        {college.mottoKannada}
      </p>
      <p className="mt-2 text-[11px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
        {college.mottoEnglish}
      </p>
    </div>
  </section>
);
