import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ClipboardList,
  IndianRupee,
  Megaphone,
  UserCheck,
} from 'lucide-react';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import { portalModules } from '@/data/college';
import { cn } from '@/lib/cn';
import {
  buttonOnDarkClass,
  containerClass,
} from '@/lib/siteStyles';

const moduleIcons = {
  Attendance: UserCheck,
  Marks: ClipboardList,
  Fees: IndianRupee,
  Notices: Megaphone,
} as const;

/** The college already runs its own management system; this is where it shows. */
export const PortalBand = () => (
  <section className="bg-scrim py-16 text-white sm:py-20 lg:py-24">
    <div
      className={cn(
        containerClass,
        'grid gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16',
      )}
    >
      <Reveal>
        <SectionHead
          tone="dark"
          eyebrow="The NNPU Academy portal"
          title="Attendance, marks, fees and notices — in one place."
          description="Students and parents sign in with the student’s College ID to the same system teachers use in class. Attendance is marked every working day, marks appear as each test is evaluated, and fee receipts and notices arrive without a paper circular."
        />
        <Link to="/login" className={cn(buttonOnDarkClass, 'mt-8')}>
          Open the college portal
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </Reveal>

      <div className="grid gap-4 sm:grid-cols-2">
        {portalModules.map((module, index) => {
          const Icon = moduleIcons[module.name];
          return (
            <Reveal key={module.name} delay={index * 90}>
              <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-white/10 text-accent-light">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-white">
                  {module.name}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/60">
                  {module.body}
                </p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </div>
  </section>
);
