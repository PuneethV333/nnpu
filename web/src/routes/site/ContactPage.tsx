import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Clock,
  LogIn,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import { EnquiryForm } from '@/components/site/EnquiryForm';
import { PageHero } from '@/components/site/PageHero';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import { college } from '@/data/college';
import { usePageMeta } from '@/hooks/usePageMeta';
import { cn } from '@/lib/cn';
import {
  buttonPrimaryClass,
  containerClass,
  eyebrowClass,
} from '@/lib/siteStyles';

const contactCardClass =
  'flex items-start gap-3.5 rounded-2xl border border-border bg-card p-5';

export default function ContactPage() {
  usePageMeta(
    'Contact',
    'Contact New National PU College, Kengeri Satellite Town, Bengaluru — address, phone numbers, email, office hours and the admissions enquiry form.',
  );

  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Talk to the admissions office."
        description="Call, write or walk in. The office is open Monday to Saturday, 9:00 am to 4:00 pm, on 80 Feet Road in Kengeri Satellite Town."
      />

      <section
        id="enquiry"
        className="scroll-mt-32 bg-background py-16 sm:py-20 lg:py-24"
      >
        <div
          className={cn(
            containerClass,
            'grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-14',
          )}
        >
          <Reveal>
            <SectionHead
              eyebrow="Reach us"
              title="One campus, two numbers, one inbox."
              description="For admissions questions, the fastest route is a call during office hours or the enquiry form beside this. We reply within one working day."
            />

            <div className="mt-8 flex flex-col gap-3">
              <div className={contactCardClass}>
                <MapPin className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                <address className="text-sm leading-relaxed not-italic text-muted-foreground">
                  <span className="block font-semibold text-primary">
                    {college.name}
                  </span>
                  {college.address.line1}
                  <br />
                  {college.address.line2}
                  <br />
                  {college.address.city}, {college.address.state}{' '}
                  {college.address.pin}
                </address>
              </div>

              <div className={contactCardClass}>
                <Phone className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                <div className="flex flex-col gap-1.5 text-sm">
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
                </div>
              </div>

              <div className={contactCardClass}>
                <Mail className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                <a
                  href={`mailto:${college.email}`}
                  className="text-sm font-semibold text-primary hover:text-accent"
                >
                  {college.email}
                </a>
              </div>

              <div className={contactCardClass}>
                <Clock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">
                  {college.officeHours}
                </p>
              </div>
            </div>

            <div className="mt-8 rounded-[2rem] border border-border bg-card p-6 sm:p-7">
              <p className={eyebrowClass}>Directions</p>
              <h3 className="mt-2 font-display text-2xl text-primary">
                Finding the campus
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                The college is on 80 Feet Road in Valagerahalli, Kengeri
                Satellite Town — look for the New National PU College board at
                the gate.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a
                  href={college.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonPrimaryClass}
                >
                  Google Maps
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
                <a
                  href={college.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-background px-5 py-3 text-sm font-semibold text-primary transition-colors hover:border-primary/20 hover:bg-muted"
                >
                  OpenStreetMap
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-1 rounded-2xl border border-border bg-card p-5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <p className="text-muted-foreground">
                Already a student, parent or teacher?
              </p>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 font-semibold text-accent hover:text-accent-strong"
              >
                <LogIn className="size-4" aria-hidden="true" />
                Sign in to the portal
              </Link>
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
