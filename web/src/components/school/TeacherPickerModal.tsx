import { useMemo, useState } from 'react';
import { Check, Search, Slash } from 'lucide-react';
import type { TeacherOption } from '@/types/users';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Primitives';

export const TeacherPickerModal = ({
  title,
  subtitle,
  teachers,
  selectedIds,
  subjectId,
  noneLabel,
  multiple = false,
  isLoading,
  onToggle,
  onClose,
}: {
  title: string;
  subtitle?: string;
  teachers: TeacherOption[];
  selectedIds: string[];
  subjectId?: string;
  noneLabel: string;
  multiple?: boolean;
  isLoading?: boolean;
  onToggle: (teacherId: string | null) => void;
  onClose: () => void;
}) => {
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? teachers.filter((t) => t.name.toLowerCase().includes(q))
      : teachers;
  }, [teachers, query]);

  const isSelected = (id: string) => selectedIds.includes(id);

  const footer = multiple
    ? subjectId
      ? 'Tap to add or remove teachers. The change is kept when you save. The ones marked in blue were recorded as teaching this subject.'
      : 'Tap to add or remove teachers. The change is kept when you save.'
    : 'Every active teacher is listed, whether or not they are staffed yet.';

  return (
    <Modal open onClose={onClose} title={title} subtitle={subtitle} size="md">
      {teachers.length > 8 ? (
        <div className="relative mb-3">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search teachers"
            aria-label="Search teachers"
            className="pl-10"
          />
        </div>
      ) : null}

      <div>
        <button
          type="button"
          aria-pressed={selectedIds.length === 0}
          onClick={() => onToggle(null)}
          className="flex w-full items-center gap-3 border-b border-muted px-2 py-3 text-left transition hover:bg-muted"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted">
            <Slash className="size-4 text-muted-foreground" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 text-[15px] font-medium text-primary">
            {noneLabel}
          </span>
          {selectedIds.length === 0 ? (
            <Check className="size-[18px] shrink-0 text-accent" aria-hidden="true" />
          ) : null}
        </button>

        {shown.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={isSelected(t.id)}
            onClick={() => onToggle(t.id)}
            className="flex w-full items-center gap-3 border-b border-muted px-2 py-3 text-left transition last:border-b-0 hover:bg-muted"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent">
              {t.name.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-primary">
                {t.name}
              </span>
              {subjectId && t.subjectIds.includes(subjectId) ? (
                <span className="mt-0.5 block text-xs text-accent">
                  Recorded as teaching this subject
                </span>
              ) : null}
            </span>
            {isSelected(t.id) ? (
              <Check
                className="size-[18px] shrink-0 text-accent"
                aria-hidden="true"
              />
            ) : null}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="mt-3 text-xs text-subtle">Loading more teachers…</p>
      ) : shown.length === 0 ? (
        <p className="mt-3 text-sm text-subtle">No teachers found.</p>
      ) : null}

      <p className="mt-4 text-xs leading-5 text-subtle">{footer}</p>
    </Modal>
  );
};
