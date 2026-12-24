import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import campusPhoto from '@/assets/home-backGround.webp';
import { Reveal } from '@/components/site/Reveal';
import { SchoolLogo } from '@/components/SchoolLogo';
import { college, stats } from '@/data/college';
import { cn } from '@/lib/cn';
import {
  buttonPrimaryClass,
  buttonSecondaryClass,
  containerClass,
  eyebrowClass,
} from '@/lib/siteStyles';

export const HeroSection = () => (
  <section className="bg-background">
    <div
      className={cn(
        containerClass,
        'grid gap-10 pt-10 pb-14 sm:pt-14 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:gap-14 lg:pt-16 lg:pb-20',
      )}
    >
      <Reveal>
        <p className={eyebrowClass}>Kengeri Satellite Town · Bengaluru</p>
        <h1 className="mt-5 font-display text-[2.9rem] leading-[0.96] tracking-tight text-balance text-primary sm:text-6xl lg:text-7xl">
          The two years that <em className="text-accent italic">shape</em>{' '}
          everything after.
        </h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {college.name} is a pre-university college for Science and Commerce —
          small sections, steady assessment, and teachers who know how every
          student is doing.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/programmes" className={buttonPrimaryClass}>
            Explore programmes
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link to="/admissions" className={buttonSecondaryClass}>
            Admissions {college.academicYear}
          </Link>
        </div>

        <p className="mt-7 text-sm text-muted-foreground">
          Run by {college.trust}, Bengaluru.
        </p>
      </Reveal>

      <Reveal delay={120} className="relative">
        <div
          aria-hidden="true"
          className="absolute -right-3 -bottom-3 top-3 left-3 rounded-[2.5rem] border-2 border-accent/20 sm:-right-4 sm:-bottom-4 sm:top-4 sm:left-4"
        />
        <figure className="relative aspect-[4/5] overflow-hidden rounded-[2.5rem] border border-border bg-scrim sm:aspect-[5/6] lg:aspect-[4/5]">
          <img
            src={campusPhoto}
            alt="The New National PU College building seen across its front lawn"
            className="h-full w-full object-cover object-[50%_36%]"
            fetchPriority="high"
            decoding="async"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-scrim/85 via-scrim/10 to-scrim/5"
          />

          <p className="absolute top-5 left-5 inline-flex items-center gap-2 rounded-full bg-card/95 px-3.5 py-1.5 text-xs font-semibold text-primary shadow-sm">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            Admissions open · {college.academicYear}
          </p>

          <figcaption className="absolute inset-x-4 bottom-4 flex items-center gap-3.5 rounded-2xl bg-card/95 p-4 shadow-lg backdrop-blur-sm sm:inset-x-5 sm:bottom-5">
            <SchoolLogo className="size-12 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-[-0.01em] text-primary">
                {college.name}
              </p>
              <p className="mt-0.5 font-kannada text-sm text-label">
                {college.mottoKannada}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {college.mottoEnglish}
              </p>
            </div>
          </figcaption>
        </figure>
      </Reveal>

      <Reveal delay={200} className="lg:col-span-2">
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border lg:grid-cols-4">
          {stats.map((stat) => (
            <li key={stat.label} className="bg-card p-5 sm:p-6">
              <p className="font-display text-4xl leading-none text-primary sm:text-5xl">
                {stat.value}
              </p>
              <p className="mt-2.5 text-sm font-semibold text-primary">
                {stat.label}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.detail}</p>
            </li>
          ))}
        </ul>
      </Reveal>
    </div>
  </section>
);
