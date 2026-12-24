import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { PageHero } from '@/components/site/PageHero';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import {
  assessmentPattern,
  combinations,
  languages,
  periodGrids,
  streams,
} from '@/data/college';
import { usePageMeta } from '@/hooks/usePageMeta';
import { cn } from '@/lib/cn';
import {
  buttonGhostOnDarkClass,
  buttonOnDarkClass,
  containerClass,
} from '@/lib/siteStyles';

export default function ProgrammesPage() {
  usePageMeta(
    'Programmes',
    'Pre-university programmes at New National PU College — Science (PCMB, PCMC) and Commerce (CEBA, SEBA), with Kannada, Hindi or Sanskrit as a second language.',
  );

  return (
    <>
      <PageHero
        eyebrow="Programmes"
        title="Science and Commerce, taught properly."
        description="Two streams, four combinations and one method: steady teaching, regular practicals, and assessment that tells students where they stand long before the board examinations."
      >
        <div className="mt-8 flex flex-wrap gap-2">
          {combinations.map((combination) => (
            <a
              key={combination.id}
              href={`#${combination.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-accent/40 hover:text-accent"
            >
              <span className="text-accent">{combination.code}</span>
              <span className="text-muted-foreground">
                {combination.stream}
              </span>
            </a>
          ))}
        </div>
      </PageHero>

      {streams.map((stream, index) => {
        const alt = index % 2 === 1;
        return (
          <section
            key={stream.id}
            className={cn(
              'py-16 sm:py-20 lg:py-24',
              alt ? 'border-b border-border bg-card' : 'bg-background',
            )}
          >
            <div className={containerClass}>
              <Reveal>
                <SectionHead
                  eyebrow={`${stream.name} stream · ${stream.combinations.length} combinations`}
                  title={stream.name}
                  description={stream.description}
                />
              </Reveal>

              <div className="mt-10 grid gap-6 md:grid-cols-2">
                {stream.combinations.map((combination, combinationIndex) => (
                  <Reveal
                    key={combination.id}
                    delay={combinationIndex * 100}
                    className="h-full"
                  >
                    <article
                      id={combination.id}
                      className={cn(
                        'flex h-full scroll-mt-32 flex-col rounded-[2rem] border border-border p-6 sm:p-8',
                        alt ? 'bg-background' : 'bg-card',
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-bold tracking-[0.08em] text-accent-strong">
                          {combination.code}
                        </span>
                        <span className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                          Two-year programme
                        </span>
                      </div>

                      <h3 className="mt-5 font-display text-3xl leading-[1.05] text-balance text-primary">
                        {combination.name}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                        {combination.summary}
                      </p>

                      <dl className="mt-6">
                        <dt className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                          Subjects
                        </dt>
                        <dd className="mt-3 flex flex-wrap gap-2">
                          {combination.subjects.map((subject) => (
                            <span
                              key={subject}
                              className="rounded-full border border-border bg-background px-3 py-1 text-sm text-label"
                            >
                              {subject}
                            </span>
                          ))}
                          <span className="rounded-full border border-transparent bg-accent-soft px-3 py-1 text-sm font-medium text-accent-strong">
                            + one second language
                          </span>
                        </dd>
                      </dl>

                      <p className="mt-6 border-t border-border pt-5 text-sm leading-relaxed text-muted-foreground">
                        <span className="font-semibold text-primary">
                          Usually leads to:{' '}
                        </span>
                        {combination.pathway}.
                      </p>
                    </article>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        );
      })}

      <section className="bg-background py-16 sm:py-20 lg:py-24">
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="Second language"
              title="Kannada, Hindi or Sanskrit."
              description="Every student chooses one second language at admission and keeps it through 1st and 2nd PUC."
            />
          </Reveal>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {languages.map((language, index) => (
              <Reveal key={language.name} delay={index * 90} className="h-full">
                <article className="h-full rounded-[2rem] border border-border bg-card p-6 sm:p-7">
                  <h3 className="font-display text-3xl text-primary">
                    {language.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {language.note}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-card py-16 sm:py-20 lg:py-24">
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="Daily rhythm"
              title="Measured mornings, one break, home by mid-afternoon."
              description="Classes begin at 8:00 am sharp, Monday to Saturday. Science sections run eight teaching periods to 2:15 pm; Commerce sections run seven to 2:05 pm."
            />
          </Reveal>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {periodGrids.map((grid, index) => (
              <Reveal key={grid.stream} delay={index * 100}>
                <article className="rounded-[2rem] border border-border bg-background p-6 sm:p-8">
                  <h3 className="font-display text-3xl text-primary">
                    {grid.stream}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {grid.summary}
                  </p>
                  <ul className="mt-5 divide-y divide-border border-t border-border">
                    {grid.slots.map((slot) => (
                      <li
                        key={slot.label + slot.time}
                        className="flex items-center justify-between gap-4 py-2.5 text-sm"
                      >
                        <span
                          className={cn(
                            slot.isBreak
                              ? 'text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase'
                              : 'text-label',
                          )}
                        >
                          {slot.label}
                        </span>
                        <span
                          className={cn(
                            'font-medium tabular-nums',
                            slot.isBreak
                              ? 'text-muted-foreground'
                              : 'text-primary',
                          )}
                        >
                          {slot.time}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section
        id="assessment"
        className="scroll-mt-32 bg-background py-16 sm:py-20 lg:py-24"
      >
        <div className={containerClass}>
          <Reveal>
            <SectionHead
              eyebrow="Assessment"
              title="How the year is assessed."
              description="Six checkpoints across the academic year — the same dates students see on the NNPU Academy portal."
            />
          </Reveal>

          <Reveal delay={100} className="mt-10">
            <ul className="rounded-[2rem] border border-border bg-card px-5 sm:px-8">
              {assessmentPattern.map((item) => (
                <li
                  key={item.period}
                  className="flex flex-col gap-1.5 border-b border-border py-5 last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-primary sm:text-base">
                      {item.period}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {item.detail}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold whitespace-nowrap text-accent-strong">
                    {item.window}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Dates follow the college calendar for 2026–27. PU Board examination
              dates are set by the Department of Pre-University Education.
            </p>
          </Reveal>

          <Reveal delay={140} className="mt-12 sm:mt-16">
            <div className="flex flex-col gap-6 rounded-[2rem] bg-scrim p-8 text-white sm:p-10 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-accent-light uppercase">
                  Choosing a combination
                </p>
                <h2 className="mt-3 font-display text-3xl leading-tight text-balance sm:text-4xl">
                  Not sure which combination fits? Talk it through with us.
                </h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link to="/contact#enquiry" className={buttonOnDarkClass}>
                  Ask a question
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
                <Link to="/admissions" className={buttonGhostOnDarkClass}>
                  Admissions steps
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
