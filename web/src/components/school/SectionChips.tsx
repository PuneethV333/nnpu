import { useMemo } from 'react';
import { Star } from 'lucide-react';
import type { Section } from '@/types/section';
import { cn } from '@/lib/cn';

export const SectionChips = ({
  sections,
  selectedIds,
  onToggle,
  activeColor = '#2563EB',
  sortByStudentCount = true,
  className,
}: {
  sections: Section[];
  selectedIds: string[];
  onToggle: (sectionId: string) => void;
  activeColor?: string;
  sortByStudentCount?: boolean;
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
        const active = selectedIds.includes(section.id);
        return (
          <button
            key={section.id}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(section.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium transition',
              !active && 'border-border bg-card text-label hover:bg-muted',
            )}
            style={
              active
                ? {
                    backgroundColor: activeColor,
                    borderColor: activeColor,
                    color: '#FFFFFF',
                  }
                : undefined
            }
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
                active ? 'text-white/80' : 'text-subtle',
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
