import { Check, Clock, Mail, MapPin, Phone, Plus } from 'lucide-react';
import { EnquiryForm } from '@/components/site/EnquiryForm';
import { PageHero } from '@/components/site/PageHero';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import {
  admissionDocuments,
  admissionFaqs,
  admissionSteps,
  college,
} from '@/data/college';
import { usePageMeta } from '@/hooks/usePageMeta';
import { cn } from '@/lib/cn';
import {
  buttonPrimaryClass,
  buttonSecondaryClass,
  containerClass,
  eyebrowClass,
} from '@/lib/siteStyles';

const keyDates = [
  { label: 'First day of academic year', date: '1 June 2026' },
  { label: 'Unit Test 1', date: '20 – 22 July 2026' },
  { label: 'Mid-term examination', date: '14 – 18 September 2026' },
  { label: 'Unit Test 2', date: '23 – 25 November 2026' },
  { label: 'Pre-board / annual examination', date: '5 – 9 January 2027' },
  { label: 'PU Board practical examination', date: 'From 20 February 2027' },
  { label: 'PU Board theory examination', date: '1 – 20 March 2027' },
];

export default function AdmissionsPage() {
  usePageMeta(
    'Admissions',
    'Admissions for 2026–27 at New National PU College, Kengeri Satellite Town, Bengaluru — eligibility, documents, key dates and the enquiry form.',
  );

  return (
    <>
      <PageHero
        eyebrow="Admissions 2026–27"
        title="Admissions for 2026–27 are open."
        description="Two streams, four combinations and a simple, single-visit process. Here is who can apply, what to bring, and every date worth planning around."
      >
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#enquiry" className={buttonPrimaryClass}>
            Send an enquiry
          </a>
          <a href={college.phones[0].href} className={buttonSecondaryClass}>
            <Phone className="size-4" aria-hidden="true" />
            {college.phones[0].display}
          </a>
        </div>
      </PageHero>

      <section className="bg-background py-16 sm:py-20 lg:py-24">
        <div className={cn(containerClass, 'grid gap-6 lg:grid-cols-2')}>
          <Reveal>
            <article className="h-full rounded-[2rem] border border-border bg-card p-7 sm:p-8">
              <p className={eyebrowClass}>Eligibility</p>
              <h2 className="mt-3 font-display text-4xl text-primary">
                Who can apply
              </h2>

              <div className="mt-7 flex flex-col gap-6">
                <div>
                  <h3 className="flex items-baseline gap-3 font-display text-2xl text-primary">
                    1st PUC
                    <span className="text-[11px] font-sans font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                      After Class 10
                    </span>
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Students who have passed Class 10 (SSLC or an equivalent
                    examination). Choose Science or Commerce, one of the four
                    combinations, and a second language.
                  </p>
                </div>
                <div className="border-t border-border pt-6">
                  <h3 className="flex items-baseline gap-3 font-display text-2xl text-primary">
                    2nd PUC
                    <span className="text-[11px] font-sans font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                      After 1st PUC
                    </span>
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Students who have completed 1st PUC. Continuing students are
                    promoted within the same section, so their College ID and
                    portal access keep working without a break.
                  </p>
                </div>
              </div>
            </article>
          </Reveal>

          <Reveal delay={100}>
            <article className="h-full rounded-[2rem] border border-border bg-card p-7 sm:p-8">
              <p className={eyebrowClass}>Documents</p>
              <h2 className="mt-3 font-display text-4xl text-primary">
                What to bring
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Bring originals for verification and one photocopy of each along
                with recent passport-size photographs.
              </p>
              <ul className="mt-6 flex flex-col gap-3.5">
                {admissionDocuments.map((document) => (
                  <li
                    key={document}
                    className="flex gap-3 text-sm leading-relaxed text-label"
                  >
                    <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                      <Check className="size-3" aria-hidden="true" />
                    </span>
                    {document}
                  </li>
                ))}
              </ul>
            </article>
          </Reveal>
        </div>
      </section>

      <section className="border-y border-border bg-card py-16 sm:py-20 lg:py-24">
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="The process"
              title="Four steps from enquiry to College ID."
              description="Most families finish everything in one visit to the campus on 80 Feet Road."
            />
          </Reveal>
          <Reveal delay={100} className="mt-10">
            <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {admissionSteps.map((step) => (
                <li
                  key={step.step}
                  className="rounded-[2rem] border border-border bg-background p-6"
                >
                  <span className="font-display text-3xl leading-none text-accent">
                    {step.step}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-primary">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      <section className="bg-background py-16 sm:py-20 lg:py-24">
        <div
          className={cn(
            containerClass,
            'grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-14',
          )}
        >
          <Reveal>
            <SectionHead
              eyebrow="Key dates"
              title="Dates to plan around."
              description="The academic year runs from 1 June 2026 to 31 March 2027, with internal assessments through the year and the PU Board examinations in February and March."
            />
            <a
              href={college.directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonSecondaryClass, 'mt-7')}
            >
              <MapPin className="size-4" aria-hidden="true" />
              Open directions to the campus
            </a>
          </Reveal>

          <Reveal delay={120}>
            <ul className="divide-y divide-border rounded-[2rem] border border-border bg-card px-6 sm:px-8">
              {keyDates.map((item) => (
                <li
                  key={item.label}
                  className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                >
                  <span className="text-sm font-semibold text-primary">
                    {item.label}
                  </span>
                  <span className="shrink-0 text-sm font-medium whitespace-nowrap text-accent-strong">
                    {item.date}
                  </span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="border-y border-border bg-card py-16 sm:py-20 lg:py-24">
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="Questions parents ask"
              title="Answers before you call."
              description="If something is not covered here, the admissions office is one call away."
            />
          </Reveal>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {admissionFaqs.map((faq, index) => (
              <Reveal key={faq.question} delay={index * 60} className="h-full">
                <details className="group h-full rounded-2xl border border-border bg-background p-6">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-base font-semibold text-primary [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-card text-primary ring-1 ring-border transition-transform group-open:rotate-45">
                      <Plus className="size-4" aria-hidden="true" />
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {faq.answer}
                  </p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section
        id="enquiry"
        className="scroll-mt-32 bg-background py-16 sm:py-20 lg:py-24"
      >
        <div
          className={cn(
            containerClass,
            'grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start lg:gap-14',
          )}
        >
          <Reveal>
            <SectionHead
              eyebrow="Enquiries"
              title="Ask us directly."
              description="Tell us a little about the student and we will help with combinations, fees and the next step. You can also walk in during office hours or call the numbers below."
            />

            <div className="mt-8 flex flex-col gap-3">
              <a
                href={college.phones[0].href}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-sm transition-colors hover:border-accent/40"
              >
                <Phone className="size-4 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-primary">
                    {college.phones[0].display}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {college.phones[0].label} line
                  </span>
                </span>
              </a>
              <a
                href={college.phones[1].href}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-sm transition-colors hover:border-accent/40"
              >
                <Phone className="size-4 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-primary">
                    {college.phones[1].display}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {college.phones[1].label} line
                  </span>
                </span>
              </a>
              <a
                href={`mailto:${college.email}`}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-sm transition-colors hover:border-accent/40"
              >
                <Mail className="size-4 shrink-0 text-accent" aria-hidden="true" />
                <span className="font-semibold text-primary">{college.email}</span>
              </a>
              <p className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-sm">
                <Clock className="size-4 shrink-0 text-accent" aria-hidden="true" />
                <span className="text-muted-foreground">
                  {college.officeHours}
                </span>
              </p>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <EnquiryForm />
          </Reveal>
        </div>
      </section>
    </>
  );
}
