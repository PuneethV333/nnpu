import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Phone } from 'lucide-react';
import sportsPhoto from '@/assets/photos/sports.webp';
import culturePhoto from '@/assets/photos/culture.webp';
import scienceLabPhoto from '@/assets/photos/science-lab.webp';
import computerLabPhoto from '@/assets/photos/computer-lab.webp';
import libraryPhoto from '@/assets/photos/library.webp';
import commerceClassPhoto from '@/assets/photos/commerce-class.webp';
import { PageHero } from '@/components/site/PageHero';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import { calendarEntries, college, facilities } from '@/data/college';
import { dayOfMonth, shortDate, shortWeekday } from '@/lib/calendar';
import { usePageMeta } from '@/hooks/usePageMeta';
import { cn } from '@/lib/cn';
import {
  buttonPrimaryClass,
  buttonSecondaryClass,
  containerClass,
} from '@/lib/siteStyles';

const gallery = [
  {
    src: sportsPhoto,
    alt: 'Students playing volleyball on the college ground in the evening light',
    title: 'On the ground',
    body: 'Volleyball and throwball before the bell, and the annual Sports Day in July.',
  },
  {
    src: culturePhoto,
    alt: 'Students performing a folk dance on stage during the annual day programme',
    title: 'Annual Day & cultural programmes',
    body: 'Folk dance, music and drama on the auditorium stage through November and December.',
  },
  {
    src: scienceLabPhoto,
    alt: 'Students in lab coats carrying out a titration experiment in the science laboratory',
    title: 'Science practicals',
    body: 'Regular lab sessions in Physics, Chemistry and Biology for both PCMB and PCMC.',
  },
  {
    src: computerLabPhoto,
    alt: 'Students working at desktop computers in the college computer laboratory',
    title: 'Computer laboratory',
    body: 'A dedicated lab for the Computer Science paper in the PCMC combination.',
  },
  {
    src: libraryPhoto,
    alt: 'Students studying together at a table in the college library',
    title: 'Library & reading room',
    body: 'Textbooks, reference material and a quiet room for study periods and exam preparation.',
  },
  {
    src: commerceClassPhoto,
    alt: 'A commerce class in discussion during a lesson',
    title: 'Commerce classrooms',
    body: 'Accountancy, Business Studies and Economics taught with current, real-world examples.',
  },
];

const collegeEvents = calendarEntries.filter((entry) => entry.type === 'event');

export default function CampusPage() {
  usePageMeta(
    'Campus life',
    'Campus life at New National PU College, Kengeri — laboratories, library, sports ground, auditorium, cultural programmes and college events.',
  );

  return (
    <>
      <PageHero
        eyebrow="Campus life"
        title="A campus with room to try things."
        description="On 80 Feet Road in Kengeri Satellite Town, college life runs from the 8:00 bell to mid-afternoon — and well beyond it, through sports days, exhibitions, cultural evenings and the annual day."
      />

      <section className="bg-background py-16 sm:py-20 lg:py-24">
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="In pictures"
              title="Where the week happens."
              description="Six places and moments that make up a typical term at NNPU."
            />
          </Reveal>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {gallery.map((item, index) => (
              <Reveal key={item.title} delay={(index % 3) * 90} className="h-full">
                <figure className="flex h-full flex-col overflow-hidden rounded-[2rem] border border-border bg-card">
                  <div className="relative aspect-[4/3] overflow-hidden bg-scrim">
                    <img
                      src={item.src}
                      alt={item.alt}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <figcaption className="p-6">
                    <h3 className="font-display text-2xl text-primary">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-card py-16 sm:py-20 lg:py-24">
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="Facilities"
              title="Everything a PU student needs on one campus."
              description="Practical rooms, a computer lab, a library, a ground and an auditorium — all within a single walk."
            />
          </Reveal>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {facilities.map((facility, index) => (
              <Reveal key={facility.name} delay={(index % 3) * 80} className="h-full">
                <article className="h-full rounded-2xl border border-border bg-background p-6">
                  <h3 className="text-base font-semibold text-primary">
                    {facility.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {facility.body}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-background py-16 sm:py-20 lg:py-24">
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="Through the year"
              title="The dates students look forward to."
              description="Ten days from the academic calendar that have nothing to do with examinations."
              action={{ label: 'Academic calendar', to: '/calendar' }}
            />
          </Reveal>

          <Reveal delay={100} className="mt-10">
            <ul className="grid gap-4 sm:grid-cols-2">
              {collegeEvents.map((entry) => (
                <li
                  key={entry.date}
                  className="flex items-center gap-4 rounded-2xl border border-border bg-card p-5"
                >
                  <div className="flex w-13 shrink-0 flex-col items-center rounded-2xl border border-border bg-background py-2">
                    <span className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      {shortWeekday(entry.date)}
                    </span>
                    <span className="font-display text-2xl leading-none text-primary">
                      {dayOfMonth(entry.date)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm leading-snug font-semibold text-primary sm:text-base">
                      {entry.title}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {shortDate(entry.date)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="border-t border-border bg-card py-16 sm:py-20">
        <div
          className={cn(
            containerClass,
            'flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between',
          )}
        >
          <div className="max-w-xl">
            <h2 className="font-display text-3xl leading-tight text-balance text-primary sm:text-4xl">
              The best way to know a campus is to walk through it.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Visit on any working day — {college.officeHours}.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/contact#enquiry" className={buttonPrimaryClass}>
              Plan a visit
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <a href={college.directionsUrl} target="_blank" rel="noopener noreferrer" className={buttonSecondaryClass}>
              Get directions
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
            <a href={college.phones[0].href} className={buttonSecondaryClass}>
              <Phone className="size-4" aria-hidden="true" />
              Call
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
