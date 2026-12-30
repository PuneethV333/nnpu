import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { Button, Card, Pill } from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import {
  formatInventoryDateTime,
  transactionTypeLabel,
  transactionTypeTone,
} from '@/lib/inventory';
import type { InventoryTransaction } from '@/types/inventory';

const personName = (person: {
  details?: { name?: string | null } | null;
} | null) => person?.details?.name ?? '—';

export const InventoryTransactionTable = ({
  transactions,
  onReturn,
  showItem = true,
  emptyTitle = 'No stock movements yet',
  emptySubtitle,
}: {
  transactions: InventoryTransaction[];
  onReturn?: (issue: InventoryTransaction) => void;
  showItem?: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
}) => {
  if (transactions.length === 0) {
    return (
      <Card>
        <EmptyState title={emptyTitle} subtitle={emptySubtitle} />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
            <tr>
              <th className="px-4 py-3">When</th>
              {showItem ? <th className="px-4 py-3">Item</th> : null}
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3 text-right">Change</th>
              <th className="px-4 py-3">Issued to / note</th>
              <th className="px-4 py-3">Recorded by</th>
              {onReturn ? (
                <th className="px-4 py-3 text-right">Actions</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {transactions.map((tx) => {
              const remaining = tx.remainingQuantity;
              return (
                <tr
                  key={tx.id}
                  className="border-b border-muted last:border-b-0"
                >
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                    {formatInventoryDateTime(tx.createdAt)}
                  </td>
                  {showItem ? (
                    <td className="px-4 py-3">
                      <Link
                        to={`/inventory/items/${tx.itemId}`}
                        className="font-semibold text-primary hover:text-accent"
                      >
                        {tx.item.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {tx.item.unit}
                      </div>
                    </td>
                  ) : null}
                  <td className="px-4 py-3">
                    <Pill
                      label={transactionTypeLabel[tx.type]}
                      color={transactionTypeTone[tx.type]}
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">
                    <span
                      style={{
                        color:
                          tx.delta > 0
                            ? '#16A34A'
                            : tx.delta < 0
                              ? '#DC2626'
                              : undefined,
                      }}
                    >
                      {tx.delta > 0 ? '+' : ''}
                      {tx.delta} {tx.item.unit}
                    </span>
                    {tx.type === 'Issue' && remaining !== null ? (
                      <div className="text-xs font-normal text-muted-foreground">
                        {remaining > 0
                          ? `${remaining} still out`
                          : 'Fully returned'}
                      </div>
                    ) : null}
                  </td>
                  <td className="max-w-[240px] px-4 py-3 text-xs text-muted-foreground">
                    {tx.issuedTo ? (
                      <div className="font-medium text-label">
                        {personName(tx.issuedTo)}
                      </div>
                    ) : null}
                    {tx.issuedToPlace ? (
                      <div className="font-medium text-label">
                        {tx.issuedToPlace}
                      </div>
                    ) : null}
                    {tx.type === 'Purchase' && tx.unitCost !== null ? (
                      <div>
                        ₹{tx.unitCost.toLocaleString('en-IN')} / {tx.item.unit}
                        {tx.vendorName ? ` · ${tx.vendorName}` : ''}
                        {tx.billNumber ? ` · Bill ${tx.billNumber}` : ''}
                      </div>
                    ) : null}
                    {tx.note ? <div>{tx.note}</div> : null}
                    {tx.returnedQuantity > 0 && tx.type === 'Issue' ? (
                      <div>Returned {tx.returnedQuantity}</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {personName(tx.recordedBy)}
                  </td>
                  {onReturn ? (
                    <td className="px-4 py-3 text-right">
                      {tx.remainingQuantity !== null &&
                      tx.remainingQuantity > 0 ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={RotateCcw}
                          onClick={() => onReturn(tx)}
                        >
                          Return
                        </Button>
                      ) : (
                        <span className="text-xs text-subtle">—</span>
                      )}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
