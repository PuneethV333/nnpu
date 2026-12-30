import { useEffect, useState } from 'react';
import { Search, UserCheck, X } from 'lucide-react';
import { useSearchInventoryStudents } from '@/hooks/useInventory';
import {
  Banner,
  Button,
  FieldLabel,
  Input,
} from '@/components/ui/Primitives';
import { formatRupees } from '@/lib/library';
import { formatStudentSection } from '@/lib/inventory';
import type { InventoryStudentSearchResult } from '@/types/inventory';

export type FineDraft = {
  student: InventoryStudentSearchResult | null;
  amount: string;
};

const studentLabel = (student: InventoryStudentSearchResult): string =>
  student.name ?? 'Unnamed student';

const studentMeta = (student: InventoryStudentSearchResult): string =>
  [student.authId, formatStudentSection(student.section)]
    .filter(Boolean)
    .join(' · ');

export const FineStudentSelector = ({
  draft,
  onChange,
  disabled = false,
  idPrefix = 'inventory-fine',
}: {
  draft: FineDraft;
  onChange: (next: FineDraft) => void;
  disabled?: boolean;
  idPrefix?: string;
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const enabled = search.length >= 2;
  const query = useSearchInventoryStudents({ search }, enabled);
  const results = query.data ?? [];

  return (
    <div className="space-y-3 rounded-2xl border border-muted bg-surface p-3">
      <div>
        <FieldLabel htmlFor={`${idPrefix}-student-search`}>
          Find active student
        </FieldLabel>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle"
            aria-hidden="true"
          />
          <Input
            id={`${idPrefix}-student-search`}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Name or admission ID"
            disabled={disabled}
            className="pl-9"
            autoComplete="off"
          />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Type at least 2 characters. Only active students are listed.
        </p>
      </div>

      {draft.student ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-accent/30 bg-accent-soft p-3">
          <div className="flex min-w-0 items-start gap-2">
            <UserCheck
              className="mt-0.5 size-4 shrink-0 text-accent"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-primary">
                {studentLabel(draft.student)}
              </p>
              <p className="text-xs text-muted-foreground">
                {studentMeta(draft.student)}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            icon={X}
            disabled={disabled}
            onClick={() => onChange({ ...draft, student: null })}
          >
            Clear
          </Button>
        </div>
      ) : null}

      {!draft.student && enabled ? (
        <div className="max-h-48 overflow-y-auto rounded-xl border border-muted bg-card">
          {query.isLoading ? (
            <p className="p-3 text-sm text-muted-foreground">
              Searching students…
            </p>
          ) : query.isError ? (
            <div className="p-3">
              <Banner tone="danger" title="Couldn't search students">
                Check the connection and try again.
              </Banner>
            </div>
          ) : results.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">
              No active student matched “{search}”.
            </p>
          ) : (
            <ul className="divide-y divide-muted">
              {results.map((student) => (
                <li key={student.userId}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onChange({ ...draft, student })
                    }
                    className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left transition hover:bg-muted disabled:opacity-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-primary">
                        {studentLabel(student)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {studentMeta(student)}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-accent">
                      Select
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <div>
        <FieldLabel htmlFor={`${idPrefix}-amount`}>
          Fine amount (whole rupees)
        </FieldLabel>
        <Input
          id={`${idPrefix}-amount`}
          inputMode="numeric"
          value={draft.amount}
          onChange={(event) => onChange({ ...draft, amount: event.target.value })}
          placeholder="250"
          disabled={disabled}
        />
      </div>
    </div>
  );
};

export const FineConfirmSummary = ({
  student,
  amount,
  note,
}: {
  student: InventoryStudentSearchResult;
  amount: number;
  note?: string | null;
}) => (
  <div className="space-y-3 rounded-2xl border border-accent/30 bg-accent-soft p-4">
    <p className="text-sm font-semibold text-primary">
      Confirm the student fine before creating it
    </p>
    <dl className="space-y-2 text-sm">
      <div className="flex items-start justify-between gap-4">
        <dt className="text-muted-foreground">Student</dt>
        <dd className="text-right font-semibold text-primary">
          {studentLabel(student)}
          {student.authId ? (
            <span className="block text-xs font-normal text-muted-foreground">
              {student.authId}
            </span>
          ) : null}
        </dd>
      </div>
      <div className="flex items-start justify-between gap-4">
        <dt className="text-muted-foreground">Class / section</dt>
        <dd className="text-right font-semibold text-primary">
          {formatStudentSection(student.section)}
        </dd>
      </div>
      <div className="flex items-start justify-between gap-4">
        <dt className="text-muted-foreground">Amount</dt>
        <dd className="text-right text-base font-bold text-primary">
          {formatRupees(amount)}
        </dd>
      </div>
      {note ? (
        <div className="flex items-start justify-between gap-4">
          <dt className="text-muted-foreground">Note</dt>
          <dd className="text-right text-primary">{note}</dd>
        </div>
      ) : null}
    </dl>
  </div>
);
