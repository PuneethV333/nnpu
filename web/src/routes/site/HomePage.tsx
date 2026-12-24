import { AdmissionsCta } from '@/components/site/home/AdmissionsCta';
import { CalendarPreview } from '@/components/site/home/CalendarPreview';
import { CampusMosaic } from '@/components/site/home/CampusMosaic';
import { HeroSection } from '@/components/site/home/HeroSection';
import { ProgrammesSection } from '@/components/site/home/ProgrammesSection';
import { PortalBand } from '@/components/site/home/PortalBand';
import { MottoBand } from '@/components/site/MottoBand';
import { usePageMeta } from '@/hooks/usePageMeta';

export default function HomePage() {
  usePageMeta(
    '',
    'New National PU College, Kengeri Satellite Town, Bengaluru — pre-university Science and Commerce programmes under Mahadeshwara Educational Trust (R). Admissions open for 2026–27.',
  );

  return (
    <>
      <HeroSection />
      <MottoBand />
      <ProgrammesSection />
      <PortalBand />
      <CampusMosaic />
      <CalendarPreview />
      <AdmissionsCta />
    </>
  );
}
