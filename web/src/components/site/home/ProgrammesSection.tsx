import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import scienceLabPhoto from '@/assets/photos/science-lab.webp';
import commerceClassPhoto from '@/assets/photos/commerce-class.webp';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import { streams } from '@/data/college';
import { cn } from '@/lib/cn';
import { containerClass } from '@/lib/siteStyles';

const streamPhotos: Record<'science' | 'commerce', { src: string; alt: string }> = {
  science: {
    src: scienceLabPhoto,
    alt: 'Students in lab coats carrying out a titration in the college science laboratory',
  },
  commerce: {
    src: commerceClassPhoto,
    alt: 'A commerce class in discussion during a lesson',
  },
};

export const ProgrammesSection = () => (
  <section className="border-b border-border bg-card py-16 sm:py-20 lg:py-24">
    <div className={containerClass}>
      <Reveal>
        <SectionHead
          eyebrow="Programmes"
          title="Science and Commerce, built on fundamentals."
          description="Two streams and four combinations, each a full two-year pre-university programme with English, a second language and continuous assessment along the way."
          action={{ label: 'See subjects & timings', to: '/programmes' }}
        />
      </Reveal>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {streams.map((stream, index) => {
          const photo = streamPhotos[stream.id];
          return (
            <Reveal key={stream.id} delay={index * 100}>
              <article className="flex h-full flex-col overflow-hidden rounded-[2rem] border border-border bg-background">
                <div className="relative aspect-[16/10] overflow-hidden">
                  <img
                    src={photo.src}
                    alt={photo.alt}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="flex flex-1 flex-col p-6 sm:p-7">
                  <p className="text-[11px] font-semibold tracking-[0.2em] text-accent uppercase">
                    {stream.name} stream · {stream.combinations.length} combinations
                  </p>
                  <h3 className="mt-2 font-display text-3xl text-primary sm:text-4xl">
                    {stream.name}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {stream.description}
                  </p>

                  <ul className="mt-6 flex-1 divide-y divide-border border-t border-border">
                    {stream.combinations.map((combination) => (
                      <li key={combination.id}>
                        <Link
                          to={`/programmes#${combination.id}`}
                          className={cn(
                            'group flex items-center gap-3 py-3.5 transition-colors',
                            'hover:text-accent focus-visible:text-accent',
                          )}
                        >
                          <span className="w-14 shrink-0 text-sm font-bold tracking-[0.04em] text-accent">
                            {combination.code}
                          </span>
                          <span className="min-w-0 flex-1 text-sm leading-snug text-label group-hover:text-primary">
                            {combination.name}
                          </span>
                          <ArrowUpRight
                            className="size-4 shrink-0 text-subtle transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>
    </div>
  </section>
);
