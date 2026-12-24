import { Banner, SectionTitle } from '@/components/ui/Primitives';
import { PromotionCard } from './PromotionCard';
import { PassOutCard } from './PassOutCard';

export const YearEndTab = () => (
  <div className="space-y-4">
    <Banner tone="warning" title="Year-end tools">
      Both actions affect whole cohorts. Each one runs a preview first so you
      can check the counts before anything is written.
    </Banner>

    <section>
      <SectionTitle title="Promote 1st PUC → 2nd PUC" />
      <PromotionCard />
    </section>

    <section>
      <SectionTitle title="Pass out graduating students" />
      <PassOutCard />
    </section>
  </div>
);
