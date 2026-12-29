import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Search } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useMyLoans } from '@/hooks/useLibrary';
import { Card, PageHeader, Pill, PillTabs } from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { formatCalendarDate, formatIstDateTime, formatRupees } from '@/lib/library';
import { cn } from '@/lib/cn';

type Tab = 'active' | 'past';

export default function MyBooksPage() {
  usePageTitle('My books');
  const [searchParams] = useSearchParams();
  const highlightLoanId = searchParams.get('loanId');
  const [tab, setTab] = useState<Tab>('active');
  const query = useMyLoans({ active: tab === 'active' });

  const loans = query.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="My books"
        subtitle="Books currently issued to you, their due dates, and your borrowing history."
      />

      <PillTabs<Tab>
        options={[
          { value: 'active', label: 'Currently borrowed' },
          { value: 'past', label: 'Past loans' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {query.isLoading ? (
        <SkeletonRows count={4} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load your books"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : loans.length === 0 ? (
        <Card>
          <EmptyState
            icon={tab === 'active' ? BookOpen : Search}
            title={
              tab === 'active' ? 'No books borrowed right now' : 'No past loans yet'
            }
            subtitle={
              tab === 'active'
                ? 'Books issued to you by the library will appear here.'
                : 'Returned books will appear here as your borrowing history.'
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {loans.map((loan) => {
            const highlighted = highlightLoanId === loan.id;
            const title = loan.copy.book.title;
            return (
              <Card
                key={loan.id}
                className={cn(
                  'space-y-3',
                  highlighted && 'border-accent ring-2 ring-accent/20',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-primary">
                      {title}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {loan.copy.book.authors.join(', ')}
                    </p>
                    <p className="mt-0.5 text-xs text-subtle">
                      Accession {loan.copy.accessionNumber}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {loan.returnedAt ? (
                      <Pill label="Returned" color="#6B7280" />
                    ) : loan.isOverdue ? (
                      <Pill
                        label={`Overdue by ${loan.daysOverdue} ${loan.daysOverdue === 1 ? 'day' : 'days'}`}
                        color="#DC2626"
                      />
                    ) : (
                      <Pill label="Issued" color="#2563EB" />
                    )}
                    {loan.renewCount > 0 ? (
                      <Pill
                        label={`Renewed ${loan.renewCount}×`}
                        color="#7C3AED"
                      />
                    ) : null}
                  </div>
                </div>

                <dl className="grid gap-2 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-subtle">Due date</dt>
                    <dd className="font-semibold text-primary">
                      {formatCalendarDate(loan.dueDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-subtle">Issued</dt>
                    <dd className="text-label">
                      {formatIstDateTime(loan.issuedAt)}
                    </dd>
                  </div>
                  {loan.returnedAt ? (
                    <div>
                      <dt className="text-xs text-subtle">Returned</dt>
                      <dd className="text-label">
                        {formatIstDateTime(loan.returnedAt)}
                      </dd>
                    </div>
                  ) : (
                    <div>
                      <dt className="text-xs text-subtle">Accrued fine</dt>
                      <dd
                        className={cn(
                          'font-semibold',
                          loan.accruedFine > 0
                            ? 'text-destructive'
                            : 'text-primary',
                        )}
                      >
                        {formatRupees(loan.accruedFine)}
                      </dd>
                    </div>
                  )}
                </dl>

                {!loan.returnedAt && loan.accruedFine > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Fines are recorded when the book is returned. Cash payment
                    is accepted at the library counter.
                  </p>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-center text-xs text-subtle">
        Need help with a loan?{' '}
        <Link to="/library/fines" className="font-semibold text-accent hover:underline">
          View your fines
        </Link>
      </p>
    </div>
  );
}
