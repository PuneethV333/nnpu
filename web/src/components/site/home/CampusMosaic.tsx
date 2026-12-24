import sportsPhoto from '@/assets/photos/sports.webp';
import culturePhoto from '@/assets/photos/culture.webp';
import libraryPhoto from '@/assets/photos/library.webp';
import scienceLabPhoto from '@/assets/photos/science-lab.webp';
import { Reveal } from '@/components/site/Reveal';
import { SectionHead } from '@/components/site/SectionHead';
import { cn } from '@/lib/cn';
import { containerClass } from '@/lib/siteStyles';

const tiles = [
  {
    src: sportsPhoto,
    alt: 'Students playing volleyball on the college ground in the evening light',
    caption: 'Sports Day on the ground',
    className: 'col-span-2 aspect-[16/10] lg:aspect-auto lg:row-span-2',
  },
  {
    src: culturePhoto,
    alt: 'Students performing a folk dance on stage during the annual day programme',
    caption: 'Annual Day & cultural programme',
    className: 'col-span-2 aspect-[16/9] lg:aspect-auto',
  },
  {
    src: libraryPhoto,
    alt: 'Students studying together at a table in the college library',
    caption: 'Library & reading room',
    className: 'col-span-1 aspect-square lg:aspect-auto',
  },
  {
    src: scienceLabPhoto,
    alt: 'Students carrying out a chemistry practical in the science laboratory',
    caption: 'Science practicals',
    className: 'col-span-1 aspect-square lg:aspect-auto',
  },
] as const;

export const CampusMosaic = () => (
  <section className="border-y border-border bg-card py-16 sm:py-20 lg:py-24">
    <div className={containerClass}>
      <Reveal>
        <SectionHead
          eyebrow="Campus life"
          title="Between the first bell and the last period."
          description="Sports days, science exhibitions, cultural evenings and the daily rush to the library — the parts of college that do not fit on a marks card."
          action={{ label: 'More of campus life', to: '/campus' }}
        />
      </Reveal>

      <Reveal delay={120} className="mt-10">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:auto-rows-[12.5rem] lg:grid-cols-4">
          {tiles.map((tile) => (
            <figure
              key={tile.caption}
              className={cn(
                'group relative overflow-hidden rounded-[1.75rem] border border-border bg-scrim',
                tile.className,
              )}
            >
              <img
                src={tile.src}
                alt={tile.alt}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-scrim/85 via-scrim/40 to-transparent px-4 pt-10 pb-3.5 text-xs font-medium text-white sm:px-5 sm:pb-4 sm:text-sm">
                {tile.caption}
              </figcaption>
            </figure>
          ))}
        </div>
      </Reveal>
    </div>
  </section>
);
