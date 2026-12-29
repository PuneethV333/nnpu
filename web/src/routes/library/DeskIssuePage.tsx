import { useEffect, useMemo, useState } from 'react';
import { BookPlus, CheckCircle2 } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuth } from '@/hooks/useAuth';
import { useIssueLoan } from '@/hooks/useLibrary';
import { useGetAllSections } from '@/hooks/useSections';
import { useGetStudents } from '@/hooks/useStudents';
import { useGetTeachers } from '@/hooks/useUsers';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  SectionTitle,
  Select,
} from '@/components/ui/Primitives';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { formatCalendarDate, formatIstDateTime } from '@/lib/library';
import type { BookLoan } from '@/types/library';

export default function DeskIssuePage() {
  usePageTitle('Issue a book');
  const { user, role } = useAuth();
  const isAdmin = role === 'Admin';

  const sectionsQuery = useGetAllSections();
  const teachersQuery = useGetTeachers();
  const issue = useIssueLoan();

  const [sectionId, setSectionId] = useState('');
  const [borrowerId, setBorrowerId] = useState('');
  const [accessionNumber, setAccessionNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<BookLoan | null>(null);
  const focusAccession = () =>
    document.getElementById('issue-accession')?.focus();

  const studentsQuery = useGetStudents(sectionId);
  const sections = useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);
  const students = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data]);

  const selectedSection = sections.find((section) => section.id === sectionId);
  const selfSelected = !!user && borrowerId === user.id && !isAdmin;

  useEffect(() => {
    focusAccession();
  }, []);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const accession = accessionNumber.trim();
    if (!borrowerId) {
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
      { accessionNumber: accession, borrowerId },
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
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="issue-section">Section (students)</FieldLabel>
              <Select
                id="issue-section"
                value={sectionId}
                onChange={(event) => {
                  setSectionId(event.target.value);
                  setBorrowerId('');
                }}
              >
                <option value="">Select a section…</option>
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.name} ({section.academicYearLabel})
                  </option>
                ))}
              </Select>
              {sectionsQuery.isError ? (
                <p className="mt-1 text-xs text-destructive">
                  {friendlyErrorMessage(sectionsQuery.error)}{' '}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => void sectionsQuery.refetch()}
                  >
                    Retry
                  </button>
                </p>
              ) : null}
            </div>

            <div>
              <FieldLabel htmlFor="issue-borrower">Borrower</FieldLabel>
              <Select
                id="issue-borrower"
                value={borrowerId}
                onChange={(event) => setBorrowerId(event.target.value)}
                disabled={
                  issue.isPending ||
                  (!students.length && !isAdmin) ||
                  (isAdmin && !(teachersQuery.data ?? []).length && !students.length)
                }
              >
                <option value="">Select a borrower…</option>
                {students.length > 0 ? (
                  <optgroup
                    label={
                      selectedSection
                        ? `Students — ${selectedSection.name}`
                        : 'Students'
                    }
                  >
                    {students.map((student) => {
                      const isSelf = student.id === user?.id;
                      const blocked = isSelf && !isAdmin;
                      return (
                        <option
                          key={student.id}
                          value={student.id}
                          disabled={blocked}
                        >
                          {student.name ?? 'Unnamed student'}
                          {blocked ? ' (you — cannot issue to yourself)' : ''}
                        </option>
                      );
                    })}
                  </optgroup>
                ) : null}
                {isAdmin && (teachersQuery.data ?? []).length > 0 ? (
                  <optgroup label="Teachers">
                    {(teachersQuery.data ?? []).map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.name} (Teacher)
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </Select>
              {studentsQuery.isLoading ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Loading students…
                </p>
              ) : null}
              {studentsQuery.isError ? (
                <p className="mt-1 text-xs text-destructive">
                  {friendlyErrorMessage(studentsQuery.error)}{' '}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => void studentsQuery.refetch()}
                  >
                    Retry
                  </button>
                </p>
              ) : null}
              {isAdmin && teachersQuery.isError ? (
                <p className="mt-1 text-xs text-destructive">
                  {friendlyErrorMessage(teachersQuery.error)}{' '}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => void teachersQuery.refetch()}
                  >
                    Retry
                  </button>
                </p>
              ) : null}
              {!isAdmin ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Librarians cannot list all teachers from this endpoint; an
                  Admin can issue to teacher borrowers. You cannot issue a book
                  to yourself.
                </p>
              ) : null}
            </div>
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
            disabled={selfSelected || !borrowerId || !accessionNumber.trim()}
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
