import { CalendarList } from '@/components/site/CalendarList';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import { college } from '@/data/college';
import { upcomingCalendar } from '@/lib/calendar';
import { cn } from '@/lib/cn';
import { containerClass } from '@/lib/siteStyles';

export const CalendarPreview = () => {
  const upcoming = upcomingCalendar(4);

  return (
    <section className="bg-background py-16 sm:py-20 lg:py-24">
      <div
        className={cn(
          containerClass,
          'grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start lg:gap-14',
        )}
      >
        <Reveal>
          <SectionHead
            eyebrow={`Academic calendar ${college.academicYear}`}
            title="What’s ahead on the calendar."
            description="Examinations, college events and holidays for the year — the same calendar students see in the NNPU Academy portal."
            action={{ label: 'See the full year', to: '/calendar' }}
          />
        </Reveal>

        <Reveal delay={120}>
          <CalendarList entries={upcoming} showMonths={false} />
        </Reveal>
      </div>
    </section>
  );
};
