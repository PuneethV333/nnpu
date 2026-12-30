import { useMemo, useState } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useOutstandingIssues } from '@/hooks/useInventory';
import { Banner, Card, PageHeader } from '@/components/ui/Primitives';
import {
  ErrorState,
  SkeletonRows,
} from '@/components/ui/Feedback';
import { InventoryTransactionTable } from '@/components/inventory/InventoryTransactionTable';
import { ReturnModal } from '@/components/inventory/InventoryTransactionModals';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import type { InventoryTransaction } from '@/types/inventory';

export default function InventoryOutstandingPage() {
  usePageTitle('Outstanding issues');
  const query = useOutstandingIssues(true);
  const issues = useMemo(() => query.data ?? [], [query.data]);
  const [returning, setReturning] = useState<InventoryTransaction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Outstanding issues"
        subtitle="Items issued to staff or places that have not been fully returned."
      />

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}

      {query.isLoading ? (
        <SkeletonRows count={5} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load outstanding issues"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : (
        <InventoryTransactionTable
          transactions={issues}
          emptyTitle="Nothing is outstanding"
          emptySubtitle="Items issued from inventory will appear here until returned."
          onReturn={(issue) => setReturning(issue)}
        />
      )}

      {returning ? (
        <ReturnModal
          issue={returning}
          onClose={() => setReturning(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
    </div>
  );
}
