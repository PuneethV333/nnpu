import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Edit3,
  PackageCheck,
  PackageX,
  Plus,
  ShoppingCart,
  Undo2,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useDeactivateInventoryItem,
  useInventoryCategories,
  useInventoryItem,
  useInventoryTransactions,
  useReactivateInventoryItem,
} from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  Pill,
  SectionTitle,
  StatCard,
} from '@/components/ui/Primitives';
import { ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';
import { InventoryItemFormModal } from '@/components/inventory/InventoryItemFormModal';
import {
  AdjustModal,
  IssueModal,
  PurchaseModal,
  ReturnModal,
  WriteOffModal,
} from '@/components/inventory/InventoryTransactionModals';
import { InventoryTransactionTable } from '@/components/inventory/InventoryTransactionTable';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import type { InventoryTransaction } from '@/types/inventory';

type ActionModal = 'purchase' | 'issue' | 'writeoff' | 'adjust' | null;

const PAGE_SIZE = 10;

export default function InventoryItemPage() {
  const { itemId = '' } = useParams();
  const itemQuery = useInventoryItem(itemId);
  const item = itemQuery.data;
  usePageTitle(item?.name ?? 'Inventory item');

  const [historyPage, setHistoryPage] = useState(1);
  const transactionsQuery = useInventoryTransactions(
    useMemo(
      () => ({ itemId, page: historyPage, pageSize: PAGE_SIZE }),
      [itemId, historyPage],
    ),
    !!item,
  );
  const categoriesQuery = useInventoryCategories(true);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );

  const deactivate = useDeactivateInventoryItem();
  const reactivate = useReactivateInventoryItem();

  const [action, setAction] = useState<ActionModal>(null);
  const [editing, setEditing] = useState(false);
  const [returning, setReturning] = useState<InventoryTransaction | null>(
    null,
  );
  const [confirmActive, setConfirmActive] = useState<
    'deactivate' | 'reactivate' | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (itemQuery.isLoading) {
    return (
      <div className="space-y-4">
        <SkeletonRows count={5} />
      </div>
    );
  }

  if (itemQuery.isError || !item) {
    return (
      <Card>
        <ErrorState
          title="Item not found"
          subtitle={
            itemQuery.isError
              ? friendlyErrorMessage(itemQuery.error)
              : 'This item may have been removed.'
          }
          onRetry={() => void itemQuery.refetch()}
        />
        <div className="mt-2 text-center">
          <Link to="/inventory/items" className="text-sm font-semibold text-accent">
            Back to items
          </Link>
        </div>
      </Card>
    );
  }

  const transactions = transactionsQuery.data?.items ?? [];
  const totalPages = transactionsQuery.data?.totalPages ?? 0;

  const onConfirmActive = () => {
    if (!confirmActive) return;
    setActionError(null);
    const mutation = confirmActive === 'deactivate' ? deactivate : reactivate;
    mutation.mutate(item.id, {
      onSuccess: () => {
        setNotice(
          confirmActive === 'deactivate'
            ? `${item.name} deactivated.`
            : `${item.name} reactivated.`,
        );
        setConfirmActive(null);
      },
      onError: (err) => {
        setActionError(friendlyErrorMessage(err));
        setConfirmActive(null);
      },
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/inventory/items"
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-accent"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to items
        </Link>
      </div>

      <PageHeader
        title={item.name}
        subtitle={`${item.category?.name ?? 'Uncategorised'} · ${item.unit}`}
        right={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={Edit3} onClick={() => setEditing(true)}>
              Edit
            </Button>
            {item.isActive ? (
              <Button
                variant="secondary"
                icon={PackageX}
                onClick={() => {
                  setActionError(null);
                  setConfirmActive('deactivate');
                }}
              >
                Deactivate
              </Button>
            ) : (
              <Button
                variant="secondary"
                icon={PackageCheck}
                onClick={() => {
                  setActionError(null);
                  setConfirmActive('reactivate');
                }}
              >
                Reactivate
              </Button>
            )}
          </div>
        }
      />

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}
      {actionError ? (
        <Banner tone="danger" title="Couldn't update this item">
          {actionError}
        </Banner>
      ) : null}
      {item.isLowStock ? (
        <Banner tone="warning" title="Low stock">
          {item.quantity} {item.unit} spare in store — at or below the reorder
          level of {item.reorderLevel} {item.unit}.
        </Banner>
      ) : null}
      {!item.isActive ? (
        <Banner tone="info" title="Inactive item">
          Purchases and issues are blocked. Returns, write-offs and adjustments
          are still accepted, and you can reactivate it above.
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Spare in store"
          value={`${item.quantity} ${item.unit}`}
          hint={item.isReturnable ? 'Returnable item' : 'Consumable item'}
        />
        <StatCard
          label="Total owned"
          value={`${item.totalOwned} ${item.unit}`}
          hint="Spare plus placed in rooms"
        />
        <StatCard
          label="Reorder level"
          value={`${item.reorderLevel} ${item.unit}`}
        />
        <StatCard label="Shelf" value={item.shelf ?? '—'} />
        <StatCard
          label="Status"
          value={
            <span className="flex flex-wrap gap-1.5">
              <Pill
                label={item.isActive ? 'Active' : 'Inactive'}
                color={item.isActive ? '#16A34A' : '#6B7280'}
              />
              {item.isLowStock ? (
                <Pill label="Low stock" color="#DC2626" />
              ) : null}
              {item.isReturnable ? (
                <Pill label="Returnable" color="#2563EB" />
              ) : null}
            </span>
          }
        />
      </div>

      <Card>
        <SectionTitle title="Stock actions" />
        <p className="mb-3 text-xs text-muted-foreground">
          Quantity can only change through a transaction below; editing the item
          never changes stock on hand.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            icon={ShoppingCart}
            disabled={!item.isActive}
            onClick={() => setAction('purchase')}
          >
            Purchase
          </Button>
          <Button
            variant="secondary"
            icon={Undo2}
            disabled={!item.isActive}
            onClick={() => setAction('issue')}
          >
            Issue
          </Button>
          <Button
            variant="secondary"
            icon={Plus}
            onClick={() => setAction('adjust')}
          >
            Adjust stock
          </Button>
          <Button
            variant="danger"
            icon={PackageX}
            onClick={() => setAction('writeoff')}
          >
            Write off
          </Button>
        </div>
      </Card>

      <div>
        <SectionTitle title="In rooms" />
        <Card className="overflow-hidden p-0">
          {(item.locations ?? []).length === 0 ? (
            <p className="px-4 py-4 text-sm text-muted-foreground">
              No units of this item are currently placed in a room or lab.
            </p>
          ) : (
            <ul>
              {(item.locations ?? []).map((entry) => (
                <li
                  key={entry.locationId}
                  className="flex items-center justify-between gap-3 border-b border-muted px-4 py-3 last:border-b-0"
                >
                  <Link
                    to={`/inventory/rooms/${entry.locationId}`}
                    className="min-w-0"
                  >
                    <span className="block truncate text-sm font-semibold text-primary hover:text-accent">
                      {entry.locationName}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {entry.locationType}
                    </span>
                  </Link>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {entry.quantity} {item.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div>
        <SectionTitle title="History" />
        {transactionsQuery.isLoading ? (
          <SkeletonRows count={4} />
        ) : transactionsQuery.isError ? (
          <Card>
            <ErrorState
              title="Couldn't load item history"
              subtitle={friendlyErrorMessage(transactionsQuery.error)}
              onRetry={() => void transactionsQuery.refetch()}
            />
          </Card>
        ) : (
          <>
            <InventoryTransactionTable
              transactions={transactions}
              showItem={false}
              emptyTitle="No movements for this item yet"
              emptySubtitle="Record a purchase or an opening-stock adjustment to set its quantity."
              onReturn={
                item.isReturnable
                  ? (issue) => setReturning(issue)
                  : undefined
              }
            />
            {totalPages > 1 ? (
              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={historyPage <= 1}
                  onClick={() =>
                    setHistoryPage((current) => Math.max(1, current - 1))
                  }
                >
                  Previous
                </Button>
                <span className="tabular-nums">
                  Page {historyPage} of {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={historyPage >= totalPages}
                  onClick={() =>
                    setHistoryPage((current) => Math.min(totalPages, current + 1))
                  }
                >
                  Next
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>

      {editing ? (
        <InventoryItemFormModal
          item={item}
          categories={categories}
          onClose={() => setEditing(false)}
          onSaved={(message) => setNotice(message)}
        />
      ) : null}
      {action === 'purchase' ? (
        <PurchaseModal
          item={item}
          onClose={() => setAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
      {action === 'issue' ? (
        <IssueModal
          item={item}
          onClose={() => setAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
      {action === 'writeoff' ? (
        <WriteOffModal
          item={item}
          onClose={() => setAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
      {action === 'adjust' ? (
        <AdjustModal
          item={item}
          onClose={() => setAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
      {returning ? (
        <ReturnModal
          issue={returning}
          onClose={() => setReturning(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}

      <ConfirmDialog
        open={!!confirmActive}
        title={
          confirmActive === 'deactivate' ? 'Deactivate item' : 'Reactivate item'
        }
        message={
          confirmActive === 'deactivate'
            ? `Deactivate ${item.name}? It will disappear from default item lists and reject new purchases and issues. Existing history is kept.`
            : `Reactivate ${item.name}? It will appear in active lists and accept purchases and issues again.`
        }
        confirmLabel={
          confirmActive === 'deactivate' ? 'Deactivate' : 'Reactivate'
        }
        danger={confirmActive === 'deactivate'}
        loading={deactivate.isPending || reactivate.isPending}
        onConfirm={onConfirmActive}
        onClose={() =>
          !deactivate.isPending &&
          !reactivate.isPending &&
          setConfirmActive(null)
        }
      />
    </div>
  );
}
