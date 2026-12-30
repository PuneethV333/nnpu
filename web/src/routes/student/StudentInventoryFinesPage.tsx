import { useMemo } from 'react';
import { ReceiptText } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useMyInventoryFines } from '@/hooks/useInventory';
import {
  Banner,
  Card,
  PageHeader,
  Pill,
  StatCard,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  formatInventoryDateTime,
  inventoryFineStatusTone,
} from '@/lib/inventory';
import { formatRupees } from '@/lib/library';
import type { InventoryMyFine } from '@/types/inventory';

export default function StudentInventoryFinesPage() {
  usePageTitle('Inventory fines');
  const query = useMyInventoryFines();
  const data = query.data;

  const { pending, settled } = useMemo(() => {
    const items = data?.items ?? [];
    return {
      pending: items.filter((fine) => fine.status === 'Pending'),
      settled: items.filter((fine) => fine.status !== 'Pending'),
    };
  }, [data]);

  const renderFine = (fine: InventoryMyFine) => (
    <Card key={fine.id} className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[15px] font-semibold text-primary">
            {fine.writeOffRequest.quantity}{' '}
            {fine.writeOffRequest.item.unit} of{' '}
            {fine.writeOffRequest.item.name}
          </p>
          <p className="text-xs text-subtle">
            {fine.writeOffRequest.location.name} ·{' '}
            {fine.writeOffRequest.reason}
          </p>
        </div>
        <div className="text-right">
          <p
            className={
              fine.status === 'Pending'
                ? 'text-base font-bold text-destructive'
                : 'text-base font-bold text-primary'
            }
          >
            {formatRupees(fine.amount)}
          </p>
          <Pill
            label={fine.status}
            color={inventoryFineStatusTone[fine.status]}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Added {formatInventoryDateTime(fine.createdAt)}
      </p>
      {fine.status !== 'Pending' ? (
        <p className="text-xs text-muted-foreground">
          {fine.status}
          {fine.settledAt
            ? ` ${formatInventoryDateTime(fine.settledAt)}`
            : ''}
        </p>
      ) : null}
      {fine.note ? (
        <p className="text-sm text-label">Note: {fine.note}</p>
      ) : null}
    </Card>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory fines"
        subtitle="Outstanding dues and your inventory fine history."
      />

      <Banner tone="info" title="Cash only — pay at the accounts counter">
        Inventory fines are collected in cash at the school office. There is no
        online payment option; an admin or accountant marks a fine paid when
        cash is received.
      </Banner>

      {query.isLoading ? (
        <SkeletonRows count={4} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load your inventory fines"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard
              label="Total due"
              value={formatRupees(data?.totalDue ?? 0)}
              hint={`${pending.length} pending ${
                pending.length === 1 ? 'fine' : 'fines'
              }`}
            />
            <StatCard
              label="Settled fines"
              value={settled.length}
              hint="Paid or waived"
            />
          </div>

          {pending.length === 0 && settled.length === 0 ? (
            <Card>
              <EmptyState
                icon={ReceiptText}
                title="No inventory fines"
                subtitle="You have no inventory fines on record."
              />
            </Card>
          ) : (
            <>
              {pending.length > 0 ? (
                <section
                  aria-labelledby="pending-inventory-fines-heading"
                  className="space-y-3"
                >
                  <h2
                    id="pending-inventory-fines-heading"
                    className="text-base font-semibold text-primary"
                  >
                    Pending
                  </h2>
                  {pending.map(renderFine)}
                </section>
              ) : null}
              {settled.length > 0 ? (
                <section
                  aria-labelledby="inventory-fine-history-heading"
                  className="space-y-3"
                >
                  <h2
                    id="inventory-fine-history-heading"
                    className="text-base font-semibold text-primary"
                  >
                    History
                  </h2>
                  {settled.map(renderFine)}
                </section>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}
