import { Link } from 'react-router-dom';
import { ArrowRight, Phone } from 'lucide-react';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import { admissionSteps, college } from '@/data/college';
import { containerClass } from '@/lib/siteStyles';

export const AdmissionsCta = () => (
  <section className="border-t border-border bg-card py-16 sm:py-20 lg:py-24">
    <div className={containerClass}>
      <Reveal>
        <SectionHead
          eyebrow="Admissions"
          title="Four steps from enquiry to School ID."
          description="Admissions for the 2026–27 academic year are open. Most families complete the whole process in a single visit to the campus."
          action={{ label: 'How admissions work', to: '/admissions' }}
        />
      </Reveal>

      <Reveal delay={100} className="mt-10">
        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {admissionSteps.map((step) => (
            <li
              key={step.step}
              className="rounded-3xl border border-border bg-background p-6"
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

      <Reveal delay={160} className="mt-12 sm:mt-16">
        <div className="flex flex-col gap-8 rounded-[2rem] bg-accent p-8 text-white sm:p-10 lg:flex-row lg:items-end lg:justify-between lg:p-14">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-white/75 uppercase">
              Visit the campus
            </p>
            <h2 className="mt-3 font-display text-4xl leading-[1.02] tracking-tight text-balance sm:text-5xl">
              Come and see the campus before you decide.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/80 sm:text-base">
              Walk in on any working day — {college.officeHours}. Meet the
              admissions team on 80 Feet Road, Kengeri Satellite Town.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/contact#enquiry"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-accent-strong transition-colors hover:bg-white/90"
            >
              Plan a visit
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <a
              href={college.phones[0].href}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/40 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Phone className="size-4" aria-hidden="true" />
              {college.phones[0].display}
            </a>
          </div>
        </div>
      </Reveal>
    </div>
  </section>
);
