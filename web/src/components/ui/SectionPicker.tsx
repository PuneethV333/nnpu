import { useMemo } from 'react';
import { Star } from 'lucide-react';
import type { Section } from '@/types/section';
import { cn } from '@/lib/cn';

/**
 * Wrapping chip list of sections. Shows the academic year beside each name so
 * two years' "2-SCI-A" are distinguishable.
 */
export const SectionPicker = ({
  sections,
  selectedId,
  onSelect,
  sortByStudentCount = true,
  disabled = false,
  className,
}: {
  sections: Section[];
  selectedId: string;
  onSelect: (sectionId: string) => void;
  sortByStudentCount?: boolean;
  disabled?: boolean;
  className?: string;
}) => {
  const sorted = useMemo(() => {
    if (!sortByStudentCount) return sections;
    return [...sections].sort(
      (a, b) => (b.studentCount ?? 0) - (a.studentCount ?? 0),
    );
  }, [sections, sortByStudentCount]);

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {sorted.map((section) => {
        const active = section.id === selectedId;
        return (
          <button
            key={section.id}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onSelect(section.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60',
              active
                ? 'border-accent bg-accent text-white'
                : 'border-border bg-card text-label hover:bg-muted',
            )}
          >
            <span>{section.name}</span>
            {section.isClassTeacher ? (
              <Star
                className={cn(
                  'size-3.5',
                  active ? 'fill-white text-white' : 'text-warning',
                )}
                aria-label="Class teacher"
              />
            ) : null}
            <span
              className={cn(
                'text-[10px]',
                active ? 'text-blue-100' : 'text-subtle',
              )}
            >
              {section.academicYearLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
};
