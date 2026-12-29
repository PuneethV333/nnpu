import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useCopies,
  useLoans,
  useMarkLoanLost,
  useRenewLoan,
  useReturnLoan,
} from '@/hooks/useLibrary';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  Pill,
  PillTabs,
  Textarea,
} from '@/components/ui/Primitives';
import {
  EmptyState,
  ErrorState,
  SkeletonRows,
} from '@/components/ui/Feedback';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  formatCalendarDate,
  formatIstDateTime,
  formatRupees,
  parseWholeRupees,
} from '@/lib/library';
import type { BookLoan } from '@/types/library';
import { cn } from '@/lib/cn';

type LoanFilter = 'active' | 'overdue' | 'returned' | 'all';
const PAGE_SIZE = 20;

const FILTER_LABEL: Record<LoanFilter, string> = {
  active: 'Active',
  overdue: 'Overdue',
  returned: 'Returned',
  all: 'All',
};

export default function DeskLoansPage() {
  usePageTitle('Loans desk');
  const [filter, setFilter] = useState<LoanFilter>('active');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const params = useMemo(() => {
    if (filter === 'active') return { active: true };
    if (filter === 'overdue') return { overdue: true };
    if (filter === 'returned') return { active: false };
    return {};
  }, [filter]);

  const query = useLoans(params);
  const loans = query.data ?? [];

  const totalPages = Math.max(1, Math.ceil(loans.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageLoans = loans.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const [returning, setReturning] = useState<BookLoan | null>(null);
  const [damageAmount, setDamageAmount] = useState('');
  const [damageNote, setDamageNote] = useState('');
  const [returnError, setReturnError] = useState<string | null>(null);

  const [renewing, setRenewing] = useState<BookLoan | null>(null);

  const [lostLoan, setLostLoan] = useState<BookLoan | null>(null);
  const [lostAmount, setLostAmount] = useState('');
  const [lostNote, setLostNote] = useState('');
  const [lostError, setLostError] = useState<string | null>(null);

  const returnMutation = useReturnLoan();
  const renewMutation = useRenewLoan();
  const lostMutation = useMarkLoanLost();

  const copiesQuery = useCopies(lostLoan?.copy.book.id ?? '', !!lostLoan);
  const lostCopy = copiesQuery.data?.find(
    (copy) => copy.id === lostLoan?.copy.id,
  );
  const priceKnown = lostCopy?.price != null;

  const openReturn = (loan: BookLoan) => {
    setReturning(loan);
    setDamageAmount('');
    setDamageNote('');
    setReturnError(null);
  };

  const openLost = (loan: BookLoan) => {
    setLostLoan(loan);
    setLostAmount('');
    setLostNote('');
    setLostError(null);
  };

  const submitReturn = () => {
    if (!returning) return;
    setReturnError(null);
    let parsedDamage: number | undefined;
    if (damageAmount.trim()) {
      const parsed = parseWholeRupees(damageAmount, 1);
      if (parsed === null) {
        setReturnError('Damage amount must be a whole rupee amount of at least ₹1.');
        return;
      }
      parsedDamage = parsed;
    }
    returnMutation.mutate(
      {
        loanId: returning.id,
        damageAmount: parsedDamage,
        damageNote: damageNote.trim() || undefined,
      },
      {
        onSuccess: () => {
          setReturning(null);
          setNotice('Book returned.');
          setActionError(null);
        },
        onError: (err) => setReturnError(friendlyErrorMessage(err)),
      },
    );
  };

  const submitRenew = () => {
    if (!renewing) return;
    setActionError(null);
    renewMutation.mutate(renewing.id, {
      onSuccess: (loan) => {
        setRenewing(null);
        setNotice(
          `Loan renewed. New due date: ${formatCalendarDate(loan.dueDate)}.`,
        );
      },
      onError: (err) => {
        setRenewing(null);
        setActionError(friendlyErrorMessage(err));
      },
    });
  };

  const submitLost = () => {
    if (!lostLoan) return;
    setLostError(null);
    if (copiesQuery.isLoading) return;
    if (copiesQuery.isError) {
      setLostError(
        'Could not read the copy price. Try again before marking it lost.',
      );
      return;
    }
    let parsedAmount: number | undefined;
    if (!priceKnown) {
      const parsed = parseWholeRupees(lostAmount, 1);
      if (parsed === null) {
        setLostError(
          'This copy has no recorded price; enter the lost amount in whole rupees (at least ₹1).',
        );
        return;
      }
      parsedAmount = parsed;
    }
    lostMutation.mutate(
      {
        loanId: lostLoan.id,
        amount: parsedAmount,
        note: lostNote.trim() || undefined,
      },
      {
        onSuccess: () => {
          setLostLoan(null);
          setNotice('Loan marked lost and a Lost fine was recorded.');
        },
        onError: (err) => setLostError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Loans"
        subtitle="Track active and overdue loans, take returns, renew or mark copies lost."
      />

      <PillTabs<LoanFilter>
        options={(['active', 'overdue', 'returned', 'all'] as LoanFilter[]).map(
          (value) => ({ value, label: FILTER_LABEL[value] }),
        )}
        value={filter}
        onChange={(next) => {
          setFilter(next);
          setPage(1);
        }}
      />

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}
      {actionError ? (
        <Banner tone="danger" title="Action failed">
          {actionError}
        </Banner>
      ) : null}

      {query.isLoading ? (
        <SkeletonRows count={6} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load loans"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : loans.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title={`No ${FILTER_LABEL[filter].toLowerCase()} loans`}
            subtitle="Loans in this view will appear here."
          />
        </Card>
      ) : (
        <>
          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                  <tr>
                    <th className="px-4 py-3">Book / accession</th>
                    <th className="px-4 py-3">Borrower</th>
                    <th className="px-4 py-3">Issued</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Accrued fine</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageLoans.map((loan) => {
                    const active = !loan.returnedAt;
                    return (
                      <tr
                        key={loan.id}
                        className="border-b border-muted last:border-b-0"
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-primary">
                            {loan.copy.book.title}
                          </p>
                          <p className="text-xs text-subtle">
                            {loan.copy.accessionNumber}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-label">
                            {loan.borrower.details?.name ?? 'Unnamed borrower'}
                          </p>
                          <p className="text-xs text-subtle">
                            {loan.borrower.role}
                            {loan.borrower.details?.email
                              ? ` · ${loan.borrower.details.email}`
                              : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {formatIstDateTime(loan.issuedAt)}
                        </td>
                        <td className="px-4 py-3 font-medium text-label">
                          {formatCalendarDate(loan.dueDate)}
                          {loan.renewCount > 0 ? (
                            <span className="block text-xs text-subtle">
                              Renewed {loan.renewCount}×
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          {loan.returnedAt ? (
                            <Pill label="Returned" color="#6B7280" />
                          ) : loan.isOverdue ? (
                            <Pill
                              label={`Overdue ${loan.daysOverdue}d`}
                              color="#DC2626"
                            />
                          ) : (
                            <Pill label="Issued" color="#2563EB" />
                          )}
                        </td>
                        <td
                          className={cn(
                            'px-4 py-3 font-semibold',
                            loan.accruedFine > 0
                              ? 'text-destructive'
                              : 'text-muted-foreground',
                          )}
                        >
                          {formatRupees(loan.accruedFine)}
                        </td>
                        <td className="px-4 py-3">
                          {active ? (
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={Undo2}
                                onClick={() => openReturn(loan)}
                              >
                                Return
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={RotateCcw}
                                disabled={loan.isOverdue}
                                title={
                                  loan.isOverdue
                                    ? 'Overdue loans cannot be renewed'
                                    : undefined
                                }
                                onClick={() => setRenewing(loan)}
                              >
                                Renew
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={AlertTriangle}
                                onClick={() => openLost(loan)}
                              >
                                Mark lost
                              </Button>
                            </div>
                          ) : (
                            <p className="text-right text-xs text-subtle">
                              {formatIstDateTime(loan.returnedAt)}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                icon={ChevronLeft}
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {safePage} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </>
      )}

      <Modal
        open={!!returning}
        onClose={() => !returnMutation.isPending && setReturning(null)}
        title="Return book"
        subtitle={
          returning
            ? `${returning.copy.book.title} · ${returning.borrower.details?.name ?? 'Borrower'}`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setReturning(null)}
              disabled={returnMutation.isPending}
            >
              Cancel
            </Button>
            <Button loading={returnMutation.isPending} onClick={submitReturn}>
              Confirm return
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {returnError ? (
            <Banner tone="danger" title="Couldn't return this book">
              {returnError}
            </Banner>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Due {formatCalendarDate(returning?.dueDate)}. Any overdue fine is
            created automatically by the server. Add a damage amount only if
            the copy came back damaged.
          </p>
          <div>
            <FieldLabel htmlFor="return-damage">Damage amount (₹, optional)</FieldLabel>
            <Input
              id="return-damage"
              inputMode="numeric"
              placeholder="Whole rupees, e.g. 150"
              value={damageAmount}
              onChange={(event) => setDamageAmount(event.target.value)}
              disabled={returnMutation.isPending}
            />
          </div>
          <div>
            <FieldLabel htmlFor="return-note">Damage note (optional)</FieldLabel>
            <Textarea
              id="return-note"
              placeholder="What was damaged?"
              value={damageNote}
              onChange={(event) => setDamageNote(event.target.value)}
              disabled={returnMutation.isPending}
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!renewing}
        title="Renew loan"
        message={
          renewing
            ? `Renew “${renewing.copy.book.title}” for ${renewing.borrower.details?.name ?? 'this borrower'}?`
            : undefined
        }
        confirmLabel="Renew"
        loading={renewMutation.isPending}
        onConfirm={submitRenew}
        onClose={() => !renewMutation.isPending && setRenewing(null)}
      />

      <Modal
        open={!!lostLoan}
        onClose={() => !lostMutation.isPending && setLostLoan(null)}
        title="Mark book lost"
        subtitle={
          lostLoan
            ? `${lostLoan.copy.book.title} · ${lostLoan.borrower.details?.name ?? 'Borrower'}`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setLostLoan(null)}
              disabled={lostMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={lostMutation.isPending}
              disabled={copiesQuery.isLoading}
              onClick={submitLost}
            >
              Confirm lost
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {lostError ? (
            <Banner tone="danger" title="Couldn't mark this lost">
              {lostError}
            </Banner>
          ) : null}
          <p className="text-sm text-muted-foreground">
            This closes the loan, marks the copy lost and creates a Lost fine.
            Any overdue fine is also recorded.
          </p>
          {copiesQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Checking copy price…</p>
          ) : copiesQuery.isError ? (
            <div className="space-y-2">
              <Banner tone="warning" title="Couldn't check the copy price">
                {friendlyErrorMessage(copiesQuery.error)}
              </Banner>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void copiesQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : priceKnown ? (
            <Banner tone="info">
              Recorded copy price: <strong>{formatRupees(lostCopy?.price ?? 0)}</strong>
              . The Lost fine will use this amount.
            </Banner>
          ) : (
            <div>
              <FieldLabel htmlFor="lost-amount">
                Lost amount (₹) — required, no price recorded
              </FieldLabel>
              <Input
                id="lost-amount"
                inputMode="numeric"
                placeholder="Whole rupees"
                value={lostAmount}
                onChange={(event) => setLostAmount(event.target.value)}
                disabled={lostMutation.isPending}
                autoFocus
              />
            </div>
          )}
          <div>
            <FieldLabel htmlFor="lost-note">Note (optional)</FieldLabel>
            <Textarea
              id="lost-note"
              placeholder="Any note for the fine record"
              value={lostNote}
              onChange={(event) => setLostNote(event.target.value)}
              disabled={lostMutation.isPending}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
