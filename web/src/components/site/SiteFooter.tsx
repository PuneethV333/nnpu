import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { SchoolLogo } from '@/components/SchoolLogo';
import { college, combinations, siteNav } from '@/data/college';
import { cn } from '@/lib/cn';
import { containerClass } from '@/lib/siteStyles';

const footerLinkClass =
  'text-sm text-white/70 transition-colors hover:text-white';

export const SiteFooter = () => (
  <footer className="overflow-hidden bg-scrim text-white">
    <div
      className={cn(
        containerClass,
        'grid gap-12 py-16 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.8fr_1fr_1.25fr] lg:gap-10 lg:py-20',
      )}
    >
      <div>
        <div className="flex items-center gap-3">
          <SchoolLogo tone="glass" className="size-14 shrink-0" />
          <div>
            <p className="text-base font-bold tracking-[-0.01em] text-white">
              {college.name}
            </p>
            <p className="mt-1 text-[10px] font-semibold tracking-[0.16em] text-white/50 uppercase">
              Kengeri Satellite Town, Bengaluru
            </p>
          </div>
        </div>
        <p className="mt-6 font-kannada text-xl leading-relaxed text-white/85">
          {college.mottoKannada}
        </p>
        <p className="mt-1 text-sm text-white/50">{college.mottoEnglish}</p>
        <p className="mt-6 max-w-xs text-sm leading-relaxed text-white/60">
          A pre-university college for Science and Commerce, run by{' '}
          {college.trust}, Bengaluru.
        </p>
      </div>

      <div>
        <h2 className="text-[11px] font-semibold tracking-[0.2em] text-white/50 uppercase">
          Explore
        </h2>
        <ul className="mt-4 flex flex-col gap-2.5">
          {siteNav.map((item) => (
            <li key={item.to}>
              <Link to={item.to} className={footerLinkClass}>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h2 className="text-[11px] font-semibold tracking-[0.2em] text-white/50 uppercase">
          Programmes
        </h2>
        <ul className="mt-4 flex flex-col gap-2.5">
          {combinations.map((combination) => (
            <li key={combination.id}>
              <Link
                to={`/programmes#${combination.id}`}
                className={footerLinkClass}
              >
                <span className="font-semibold text-white/85">
                  {combination.code}
                </span>{' '}
                <span className="text-white/55">
                  {combination.stream === 'Science' ? 'Science' : 'Commerce'}
                </span>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/login" className={cn(footerLinkClass, 'text-accent-light')}>
              NNPU Academy portal
            </Link>
          </li>
        </ul>
      </div>

      <div>
        <h2 className="text-[11px] font-semibold tracking-[0.2em] text-white/50 uppercase">
          Visit &amp; contact
        </h2>
        <address className="mt-4 flex flex-col gap-3 text-sm not-italic text-white/70">
          <p className="flex gap-2.5">
            <MapPin className="mt-0.5 size-4 shrink-0 text-accent-light" aria-hidden="true" />
            <span>
              {college.address.line1}
              <br />
              {college.address.line2}
              <br />
              {college.address.city}, {college.address.state} {college.address.pin}
            </span>
          </p>
          <p className="flex items-center gap-2.5">
            <Phone className="size-4 shrink-0 text-accent-light" aria-hidden="true" />
            <a href={college.phones[0].href} className="hover:text-white">
              {college.phones[0].display}
            </a>
          </p>
          <p className="flex items-center gap-2.5">
            <Mail className="size-4 shrink-0 text-accent-light" aria-hidden="true" />
            <a href={`mailto:${college.email}`} className="hover:text-white">
              {college.email}
            </a>
          </p>
        </address>
        <p className="mt-4 text-xs text-white/50">{college.officeHours}</p>
      </div>
    </div>

    <div aria-hidden="true" className="pointer-events-none select-none">
      <p className="mx-auto w-full max-w-6xl px-4 font-display text-[15vw] leading-[0.78] tracking-tight whitespace-nowrap text-white/[0.055] sm:px-6 lg:px-8">
        New National
      </p>
    </div>

    <div className="border-t border-white/10">
      <div
        className={cn(
          containerClass,
          'flex flex-col gap-3 py-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between',
        )}
      >
        <p>
          © {new Date().getFullYear()} {college.name} · {college.trust}, Bengaluru
        </p>
        <p>
          Admissions open · Academic year {college.academicYear}
        </p>
      </div>
    </div>
  </footer>
);
