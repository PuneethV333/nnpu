import { useEffect, useMemo, useState } from 'react';
import { BookPlus, CheckCircle2 } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuth } from '@/hooks/useAuth';
import { useIssueLoan, useSearchBorrowers } from '@/hooks/useLibrary';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  SectionTitle,
} from '@/components/ui/Primitives';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { formatCalendarDate, formatIstDateTime } from '@/lib/library';
import type { BookLoan, Borrower } from '@/types/library';

const borrowerMeta = (borrower: Borrower): string => {
  const parts: string[] = [borrower.role];
  if (borrower.section) {
    parts.push(
      `${borrower.section.name} (${borrower.section.academicYearLabel})`,
    );
  }
  if (borrower.authId) parts.push(borrower.authId);
  return parts.join(' · ');
};

export default function DeskIssuePage() {
  usePageTitle('Issue a book');
  const { user, role } = useAuth();
  const isAdmin = role === 'Admin';

  const issue = useIssueLoan();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedBorrower, setSelectedBorrower] = useState<Borrower | null>(
    null,
  );
  const [accessionNumber, setAccessionNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<BookLoan | null>(null);
  const focusAccession = () =>
    document.getElementById('issue-accession')?.focus();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const borrowerParams = useMemo(
    () => ({
      search: search || undefined,
      page,
    }),
    [search, page],
  );
  const borrowersQuery = useSearchBorrowers(borrowerParams);
  const borrowers = useMemo(
    () => borrowersQuery.data?.items ?? [],
    [borrowersQuery.data],
  );
  const totalPages = borrowersQuery.data?.totalPages ?? 0;

  const selfSelected =
    !!user && selectedBorrower?.userId === user.id && !isAdmin;

  useEffect(() => {
    focusAccession();
  }, []);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const accession = accessionNumber.trim();
    if (!selectedBorrower) {
      setError('Choose a borrower first.');
      return;
    }
    if (selfSelected) {
      setError('Librarians cannot issue books to themselves.');
      return;
    }
    if (!accession) {
      setError('Enter the accession number printed on the copy.');
      return;
    }

    issue.mutate(
      { accessionNumber: accession, borrowerId: selectedBorrower.userId },
      {
        onSuccess: (loan) => {
          setIssued(loan);
          setAccessionNumber('');
          setError(null);
          focusAccession();
        },
        onError: (err) => {
          setError(friendlyErrorMessage(err));
          focusAccession();
        },
      },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Issue a book"
        subtitle="Select a borrower, then scan or type the accession number and press Enter."
      />

      {issued ? (
        <Banner tone="success" title="Book issued">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            <strong>{issued.copy.book.title}</strong>
            <span>
              (accession {issued.copy.accessionNumber}) to{' '}
              {issued.borrower.details?.name ?? 'borrower'} — due{' '}
              <strong>{formatCalendarDate(issued.dueDate)}</strong>.
            </span>
          </span>
        </Banner>
      ) : null}

      {error ? (
        <Banner tone="danger" title="Couldn't issue this book">
          {error}
        </Banner>
      ) : null}

      <Card>
        <SectionTitle title="Issue form" />
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <FieldLabel htmlFor="issue-borrower-search">Borrower</FieldLabel>
            <Input
              id="issue-borrower-search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Search active students and teachers by name or auth ID"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              disabled={issue.isPending}
            />

            {selectedBorrower ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent/5 px-3 py-2">
                <div>
                  <p className="text-sm font-semibold text-primary">
                    {selectedBorrower.name ?? 'Unnamed borrower'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {borrowerMeta(selectedBorrower)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedBorrower(null)}
                  disabled={issue.isPending}
                >
                  Clear
                </Button>
              </div>
            ) : null}

            <div className="mt-2 rounded-xl border border-border">
              {borrowersQuery.isLoading ? (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                  Loading borrowers…
                </p>
              ) : borrowersQuery.isError ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-xs text-destructive">
                  <span>{friendlyErrorMessage(borrowersQuery.error)}</span>
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => void borrowersQuery.refetch()}
                  >
                    Retry
                  </button>
                </div>
              ) : borrowers.length === 0 ? (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                  {search
                    ? 'No active students or teachers match this search.'
                    : 'No active borrowers found.'}
                </p>
              ) : (
                <div className="max-h-64 divide-y divide-border overflow-y-auto">
                  {borrowers.map((borrower) => {
                    const blocked = borrower.userId === user?.id && !isAdmin;
                    const selected =
                      borrower.userId === selectedBorrower?.userId;
                    return (
                      <button
                        key={borrower.userId}
                        type="button"
                        disabled={blocked || issue.isPending}
                        aria-pressed={selected}
                        onClick={() => {
                          setSelectedBorrower(borrower);
                          setError(null);
                        }}
                        className={`flex w-full flex-col items-start px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          selected ? 'bg-accent/5' : 'hover:bg-muted'
                        }`}
                      >
                        <span className="text-sm font-semibold text-primary">
                          {borrower.name ?? 'Unnamed borrower'}
                          {blocked ? ' (you — cannot issue to yourself)' : ''}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {borrowerMeta(borrower)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {totalPages > 1 ? (
              <div className="mt-2 flex items-center justify-between gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1 || borrowersQuery.isFetching}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  Page {page} of {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= totalPages || borrowersQuery.isFetching}
                  onClick={() => setPage((prev) => prev + 1)}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="issue-accession">Accession number</FieldLabel>
            <Input
              id="issue-accession"
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="e.g. ACC-0001 — scan or type, then press Enter"
              value={accessionNumber}
              onChange={(event) => setAccessionNumber(event.target.value)}
              disabled={issue.isPending}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              A USB barcode scanner acts as a keyboard: with a borrower chosen,
              scanning the label followed by Enter issues the copy.
            </p>
          </div>

          {selfSelected ? (
            <Banner tone="warning" title="Self-issue is not allowed">
              Librarians cannot issue books to themselves. Choose another
              borrower or ask an Admin.
            </Banner>
          ) : null}

          <Button
            type="submit"
            icon={BookPlus}
            loading={issue.isPending}
            disabled={
              !selectedBorrower || selfSelected || !accessionNumber.trim()
            }
          >
            Confirm issue
          </Button>
        </form>
      </Card>

      {issued ? (
        <Card className="space-y-1 text-sm text-muted-foreground">
          <p>
            Last issue: {issued.copy.book.title} · borrower{' '}
            {issued.borrower.details?.name ?? '—'} · due{' '}
            {formatCalendarDate(issued.dueDate)} · issued{' '}
            {formatIstDateTime(issued.issuedAt)}
          </p>
        </Card>
      ) : null}
    </div>
  );
}
