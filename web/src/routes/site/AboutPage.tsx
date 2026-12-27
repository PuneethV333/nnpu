import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Clock, Mail, MapPin, Phone } from 'lucide-react';
import libraryPhoto from '@/assets/photos/library.webp';
import { MottoBand } from '@/components/site/MottoBand';
import { PageHero } from '@/components/site/PageHero';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import { college } from '@/data/college';
import { usePageMeta } from '@/hooks/usePageMeta';
import { cn } from '@/lib/cn';
import {
  buttonPrimaryClass,
  buttonSecondaryClass,
  containerClass,
  eyebrowClass,
} from '@/lib/siteStyles';

const pillars = [
  {
    title: 'Vision',
    body: 'To be the pre-university college that families in Kengeri recommend without hesitation — where every student is known, taught well, and prepared for what comes next.',
  },
  {
    title: 'Mission',
    body: 'To teach the pre-university curriculum thoroughly and patiently, to assess continuously so no student is surprised at the board examinations, and to keep parents informed at every step.',
  },
  {
    title: 'Method',
    body: 'Compact sections, attendance every working day, a written assessment every few weeks, and a portal that puts the record — marks, fees and notices — in the hands of students and parents.',
  },
];

export default function AboutPage() {
  usePageMeta(
    'About',
    'About New National PU College — a pre-university college for Science and Commerce in Kengeri Satellite Town, Bengaluru, run by Mahadeshwara Educational Trust (R).',
  );

  return (
    <>
      <PageHero
        eyebrow="About NNPU"
        title="A pre-university college built around its students."
        description="New National PU College brings the two-year pre-university programme in Science and Commerce to Kengeri Satellite Town, under Mahadeshwara Educational Trust (R), Bengaluru."
      />

      <section className="bg-background py-16 sm:py-20 lg:py-24">
        <div
          className={cn(
            containerClass,
            'grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-14',
          )}
        >
          <Reveal>
            <figure className="overflow-hidden rounded-[2rem] border border-border bg-scrim">
              <img
                src={libraryPhoto}
                alt="Students studying together at a long table in the college library"
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] h-full w-full object-cover"
              />
            </figure>
          </Reveal>

          <Reveal delay={120}>
            <p className={eyebrowClass}>Who we are</p>
            <h2 className="mt-3 font-display text-4xl leading-[1.02] tracking-tight text-balance text-primary sm:text-5xl">
              Two years, done with care.
            </h2>
            <div className="mt-5 flex flex-col gap-4 text-base leading-relaxed text-muted-foreground">
              <p>
                The college offers the two-year pre-university programme across
                Science (PCMB and PCMC) and Commerce (CEBA and SEBA), with
                English and a second language — Kannada, Hindi or Sanskrit —
                alongside the core subjects.
              </p>
              <p>
                Classes run in compact sections from 8:00 in the morning, Monday
                to Saturday. Assessment is continuous: two unit tests, a
                mid-term examination and pre-boards before the PU Board
                examinations in March, so progress is visible long before the
                final result.
              </p>
              <p>
                We are located on 80 Feet Road in Valagerahalli, Kengeri
                Satellite Town, and run our own college management system — the
                NNPU Academy portal — which keeps attendance, marks and fees
                visible to students and parents.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <MottoBand />

      <section className="border-y border-border bg-card py-16 sm:py-20 lg:py-24">
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="What we stand for"
              title="Vision, mission and the everyday method."
              description="Three statements that decide how the college is run — from the timetable to the report card."
            />
          </Reveal>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {pillars.map((pillar, index) => (
              <Reveal key={pillar.title} delay={index * 100}>
                <article className="h-full rounded-[2rem] border border-border bg-background p-7">
                  <h3 className="font-display text-3xl text-primary">
                    {pillar.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {pillar.body}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>

          <Reveal delay={120} className="mt-12">
            <div className="flex flex-col gap-5 rounded-[2rem] border border-border bg-background p-7 sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <div>
                <h3 className="font-display text-2xl text-primary sm:text-3xl">
                  How the year is assessed
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  Two unit tests, a mid-term examination, pre-boards and the PU
                  Board examinations — with the college calendar for each one.
                </p>
              </div>
              <Link
                to="/programmes#assessment"
                className={cn(buttonSecondaryClass, 'shrink-0 self-start sm:self-auto')}
              >
                See the assessment pattern
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="bg-background py-16 sm:py-20 lg:py-24">
        <div
          className={cn(
            containerClass,
            'grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-14',
          )}
        >
          <Reveal>
            <SectionHead
              eyebrow="Visit"
              title="On 80 Feet Road, in Kengeri Satellite Town."
              description="The admissions office is open Monday to Saturday. Walk in with your questions, or call ahead and we will keep time for you."
            />
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={college.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonPrimaryClass}
              >
                Get directions
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
              <Link to="/contact" className={buttonSecondaryClass}>
                Contact the office
              </Link>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <div className="rounded-[2rem] border border-border bg-card p-7 sm:p-8">
              <h3 className="font-display text-2xl text-primary">The office</h3>
              <address className="mt-5 flex flex-col gap-4 text-sm not-italic">
                <p className="flex gap-3 text-muted-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>
                    <span className="block font-semibold text-primary">
                      {college.name}
                    </span>
                    {college.address.line1}
                    <br />
                    {college.address.line2}
                    <br />
                    {college.address.city}, {college.address.state}{' '}
                    {college.address.pin}
                  </span>
                </p>
                <p className="flex items-center gap-3 text-muted-foreground">
                  <Phone className="size-4 shrink-0 text-accent" aria-hidden="true" />
                  <span className="flex flex-col gap-1">
                    {college.phones.map((phone) => (
                      <a
                        key={phone.href}
                        href={phone.href}
                        className="font-semibold text-primary hover:text-accent"
                      >
                        {phone.display}
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          {phone.label}
                        </span>
                      </a>
                    ))}
                  </span>
                </p>
                <p className="flex items-center gap-3 text-muted-foreground">
                  <Mail className="size-4 shrink-0 text-accent" aria-hidden="true" />
                  <a
                    href={`mailto:${college.email}`}
                    className="font-semibold text-primary hover:text-accent"
                  >
                    {college.email}
                  </a>
                </p>
                <p className="flex items-center gap-3 text-muted-foreground">
                  <Clock className="size-4 shrink-0 text-accent" aria-hidden="true" />
                  {college.officeHours}
                </p>
              </address>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
