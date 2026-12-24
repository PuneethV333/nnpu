import { useMemo, useState } from 'react';
import { MoreHorizontal, Search, UserX } from 'lucide-react';
import { useGetAllSections } from '@/hooks/useSections';
import { useGetStudents } from '@/hooks/useStudents';
import {
  Banner,
  Card,
  FieldLabel,
  Input,
  Pill,
  SectionTitle,
} from '@/components/ui/Primitives';
import {
  EmptyState,
  ErrorState,
  SkeletonRows,
} from '@/components/ui/Feedback';
import { SectionChips } from './SectionChips';
import { AddStudentsCard } from './AddStudentsCard';
import { StudentActionsModal } from './StudentActionsModal';

type Student = { id: string; name: string | null };

export const StudentsTab = () => {
  const {
    data: sections,
    isLoading: sectionsLoading,
    isError,
    refetch,
  } = useGetAllSections();
  const [sectionId, setSectionId] = useState('');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<Student | null>(null);
  const [statusById, setStatusById] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const {
    data: students,
    isLoading: studentsLoading,
    isError: studentsError,
    refetch: refetchStudents,
  } = useGetStudents(sectionId);

  const section = (sections ?? []).find((s) => s.id === sectionId) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students ?? [];
    return (students ?? []).filter((s) =>
      (s.name ?? s.id).toLowerCase().includes(q),
    );
  }, [students, query]);

  return (
    <div className="space-y-4">
      <SectionTitle title="Manage students" />

      {notice ? (
        <Banner
          tone="success"
          title={notice.title}
          action={
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          }
        >
          {notice.message}
        </Banner>
      ) : null}

      {sectionsLoading ? (
        <SkeletonRows count={2} />
      ) : isError ? (
        <ErrorState
          title="Couldn't load sections"
          subtitle="Check your connection and try again."
          onRetry={() => void refetch()}
        />
      ) : !sections || sections.length === 0 ? (
        <Card>
          <EmptyState
            title="No sections yet"
            subtitle="Create a section before adding students."
          />
        </Card>
      ) : (
        <Card>
          <FieldLabel>Section</FieldLabel>
          <SectionChips
            sections={sections}
            selectedIds={sectionId ? [sectionId] : []}
            onToggle={(id) => {
              setSectionId(id === sectionId ? '' : id);
              setQuery('');
            }}
          />
        </Card>
      )}

      {section ? (
        <section className="space-y-3">
          <SectionTitle
            title="Students"
            right={
              <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                {students?.length ?? 0}
              </span>
            }
          />

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name"
              aria-label="Search students by name"
              className="pl-10"
            />
          </div>

          {studentsLoading ? (
            <SkeletonRows count={5} />
          ) : studentsError ? (
            <ErrorState
              title="Couldn't load students"
              subtitle="Check your connection and try again."
              onRetry={() => void refetchStudents()}
            />
          ) : filtered.length === 0 ? (
            <Card>
              <EmptyState
                icon={UserX}
                title={
                  query
                    ? 'No student matches that search.'
                    : 'No students enrolled in this section.'
                }
              />
            </Card>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-muted bg-card">
              {filtered.map((s, idx) => {
                const known = statusById[s.id];
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActive(s)}
                    aria-label={`Manage ${s.name ?? s.id}`}
                    className={
                      idx !== filtered.length - 1
                        ? 'flex w-full items-center gap-3 border-b border-muted px-4 py-3 text-left transition hover:bg-muted'
                        : 'flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-muted'
                    }
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold text-muted-foreground">
                      {(s.name ?? s.id).charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-primary">
                      {s.name ?? s.id}
                    </span>
                    {known === false ? (
                      <Pill label="Deactivated" color="#DC2626" />
                    ) : null}
                    <MoreHorizontal
                      className="size-[18px] shrink-0 text-subtle"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      <section className="space-y-3">
        <SectionTitle title="Adding students" />
        <AddStudentsCard />
      </section>

      {active && section ? (
        <StudentActionsModal
          key={active.id}
          student={active}
          currentSection={section}
          sections={sections ?? []}
          isActive={statusById[active.id]}
          onStatusChange={(userId, isActive) =>
            setStatusById((prev) => ({ ...prev, [userId]: isActive }))
          }
          onClose={() => setActive(null)}
          onNotice={(title, message) => setNotice({ title, message })}
        />
      ) : null}
    </div>
  );
};
