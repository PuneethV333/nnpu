import { useMemo } from 'react';
import type { Section } from '@/types/section';
import { SectionChips } from './SectionChips';

export const SectionPickerGroups = ({
  sections,
  selectedIds,
  onChange,
  activeColor,
}: {
  sections: Section[];
  selectedIds: string[];
  onChange: (next: string[]) => void;
  activeColor?: string;
}) => {
  const groups = useMemo(() => {
    const map = new Map<string, Section[]>();
    sections.forEach((s) => {
      map.set(s.className, [...(map.get(s.className) ?? []), s]);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([className, list]): [string, Section[]] => [
        className,
        [...list].sort((a, b) => (b.studentCount ?? 0) - (a.studentCount ?? 0)),
      ]);
  }, [sections]);

  const toggle = (id: string) =>
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );

  return (
    <div className="space-y-3.5">
      {groups.map(([className, list]) => {
        const ids = list.map((s) => s.id);
        const allSelected = ids.every((id) => selectedIds.includes(id));

        return (
          <div key={className}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-label">
                Class {className}
              </p>
              <button
                type="button"
                onClick={() =>
                  onChange(
                    allSelected
                      ? selectedIds.filter((id) => !ids.includes(id))
                      : Array.from(new Set([...selectedIds, ...ids])),
                  )
                }
                className="text-xs font-semibold text-accent hover:underline"
              >
                {allSelected ? 'Clear' : 'Select all'}
              </button>
            </div>
            <SectionChips
              sections={list}
              selectedIds={selectedIds}
              onToggle={toggle}
              activeColor={activeColor}
              sortByStudentCount={false}
            />
          </div>
        );
      })}
    </div>
  );
};
