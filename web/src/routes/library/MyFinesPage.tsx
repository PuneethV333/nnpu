import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Banknote, ReceiptText } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useMyFines } from '@/hooks/useLibrary';
import { Banner, Card, PageHeader, Pill, StatCard } from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  fineStatusTone,
  formatCalendarDate,
  formatIstDateTime,
  formatRupees,
} from '@/lib/library';
import { cn } from '@/lib/cn';

export default function MyFinesPage() {
  usePageTitle('Fines');
  const [searchParams] = useSearchParams();
  const highlightLoanId = searchParams.get('loanId');
  const query = useMyFines();
  const data = query.data;

  const { pending, settled } = useMemo(() => {
    const items = data?.items ?? [];
    return {
      pending: items.filter((fine) => fine.status === 'Pending'),
      settled: items.filter((fine) => fine.status !== 'Pending'),
    };
  }, [data]);

  const totalDue = data?.totalDue ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Library fines"
        subtitle="Outstanding dues and your fine history."
      />

      <Banner tone="info" title="Cash only — pay at the library">
        Library fines are collected in cash at the librarian desk. There is no
        online payment option; the librarian marks a fine paid when cash is
        received.
      </Banner>

      {query.isLoading ? (
        <SkeletonRows count={4} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load your fines"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard
              label="Total due"
              value={formatRupees(totalDue)}
              hint={`${pending.length} pending ${pending.length === 1 ? 'fine' : 'fines'}`}
            />
            <StatCard
              label="Settled fines"
              value={settled.length}
              hint="Paid or waived"
            />
          </div>

          {pending.length > 0 ? (
            <section aria-labelledby="pending-fines-heading" className="space-y-3">
              <h2
                id="pending-fines-heading"
                className="text-base font-semibold text-primary"
              >
                Pending
              </h2>
              {pending.map((fine) => (
                <Card
                  key={fine.id}
                  className={cn(
                    'space-y-2',
                    highlightLoanId === fine.loanId &&
                      'border-accent ring-2 ring-accent/20',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[15px] font-semibold text-primary">
                        {fine.loan.copy.book.title}
                      </p>
                      <p className="text-xs text-subtle">
                        Accession {fine.loan.copy.accessionNumber} · due{' '}
                        {formatCalendarDate(fine.loan.dueDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold text-destructive">
                        {formatRupees(fine.amount)}
                      </p>
                      <Pill
                        label={fine.reason}
                        color={fineStatusTone(fine.status)}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Added {formatIstDateTime(fine.createdAt)}
                  </p>
                  {fine.note ? (
                    <p className="text-sm text-label">Note: {fine.note}</p>
                  ) : null}
                </Card>
              ))}
            </section>
          ) : null}

          {settled.length === 0 && pending.length === 0 ? (
            <Card>
              <EmptyState
                icon={ReceiptText}
                title="No library fines"
                subtitle="You have no fines on record."
              />
            </Card>
          ) : settled.length > 0 ? (
            <section aria-labelledby="fine-history-heading" className="space-y-3">
              <h2
                id="fine-history-heading"
                className="text-base font-semibold text-primary"
              >
                History
              </h2>
              {settled.map((fine) => (
                <Card
                  key={fine.id}
                  className={cn(
                    'space-y-2',
                    highlightLoanId === fine.loanId &&
                      'border-accent ring-2 ring-accent/20',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[15px] font-semibold text-primary">
                        {fine.loan.copy.book.title}
                      </p>
                      <p className="text-xs text-subtle">
                        {fine.reason} · {formatRupees(fine.amount)}
                      </p>
                    </div>
                    <Pill
                      label={fine.status}
                      color={fineStatusTone(fine.status)}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Settled {formatIstDateTime(fine.settledAt)}
                    {fine.settledBy?.details?.name
                      ? ` by ${fine.settledBy.details.name}`
                      : ''}
                  </p>
                  {fine.note ? (
                    <p className="text-sm text-label">Note: {fine.note}</p>
                  ) : null}
                </Card>
              ))}
            </section>
          ) : (
            <Card>
              <EmptyState
                icon={Banknote}
                title="No fine history yet"
                subtitle="Paid and waived fines will be listed here."
              />
            </Card>
          )}
        </>
      )}
    </div>
  );
}
