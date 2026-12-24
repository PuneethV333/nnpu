import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutGrid, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useGetMySections } from '@/hooks/useSections';
import { SectionPicker } from '@/components/ui/SectionPicker';
import { Banner, Button, Card, PageHeader } from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import { ClassDetail } from '@/components/classes/ClassDetail';
import { errorMessage } from '@/lib/errorMessage';

/**
 * Teacher classes — the web counterpart of `app/(tabs)/classes.tsx`.
 *
 * Differs from the phone in one deliberate way: the picker lists
 * `/sections/mine` (sections the teacher leads or teaches), not every section
 * in the school. Staffing is visible only to admins, so a teacher's useful
 * list is the one they can actually act in.
 */
export default function ClassesPage() {
  usePageTitle('Classes');

  const [searchParams] = useSearchParams();
  const [sectionId, setSectionId] = useState(
    searchParams.get('sectionId') ?? '',
  );

  const {
    data: sections,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useGetMySections();

  const selected = sections?.find((section) => section.id === sectionId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Classes"
        subtitle="Your sections, subjects and students"
      />

      <section aria-label="Sections" aria-busy={isFetching}>
        {isLoading ? (
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-full" />
            ))}
          </div>
        ) : isError ? (
          <Banner
            tone="danger"
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                loading={isFetching}
                onClick={() => void refetch()}
              >
                Try again
              </Button>
            }
          >
            {errorMessage(
              error,
              "Couldn't load your sections. Check your connection.",
            )}
          </Banner>
        ) : sections && sections.length > 0 ? (
          <SectionPicker
            sections={sections}
            selectedId={sectionId}
            onSelect={setSectionId}
            sortByStudentCount={false}
          />
        ) : (
          <p className="text-sm text-subtle">No sections assigned yet.</p>
        )}
      </section>

      {selected ? (
        <ClassDetail section={selected} />
      ) : !isLoading && !isError ? (
        <Card>
          <EmptyState
            icon={LayoutGrid}
            title={
              sections && sections.length > 0
                ? 'Pick a class'
                : 'No sections yet'
            }
            subtitle={
              sections && sections.length > 0
                ? 'Choose a class to see its subjects and students.'
                : 'Sections appear once you are assigned to teach one, or made class teacher.'
            }
          />
        </Card>
      ) : null}
    </div>
  );
}
