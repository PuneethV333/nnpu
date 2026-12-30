import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  IndianRupee,
  Package,
  PackageOpen,
  RotateCcw,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useInventoryItems,
  useInventorySummary,
  useOutstandingIssues,
} from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  SectionTitle,
  StatCard,
} from '@/components/ui/Primitives';
import { ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { formatRupees } from '@/lib/library';

export default function InventoryOverviewPage() {
  usePageTitle('Inventory overview');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const range = useMemo(
    () => ({
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    }),
    [from, to],
  );
  const summaryQuery = useInventorySummary(range);
  const lowStockQuery = useInventoryItems(
    { lowStock: true, active: true, page: 1, pageSize: 5 },
    true,
  );
  const outstandingQuery = useOutstandingIssues(true);

  const summary = summaryQuery.data;
  const lowStockItems = lowStockQuery.data?.items ?? [];
  const outstanding = outstandingQuery.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory"
        subtitle="Stock levels, purchases, issues and outstanding returns."
        right={
          <Link to="/inventory/items">
            <Button icon={PackageOpen}>Open items</Button>
          </Link>
        }
      />

      {summaryQuery.isError ? (
        <Banner tone="danger" title="Couldn't load the inventory summary">
          {friendlyErrorMessage(summaryQuery.error)}
        </Banner>
      ) : null}

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <FieldLabel htmlFor="inventory-range-from">From</FieldLabel>
            <Input
              id="inventory-range-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="inventory-range-to">To</FieldLabel>
            <Input
              id="inventory-range-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button
              variant="secondary"
              onClick={() => {
                setFrom('');
                setTo('');
              }}
              disabled={!from && !to}
            >
              Clear dates
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Purchase spend uses the selected dates (Asia/Kolkata). Stock counts
          are current totals.
        </p>
      </Card>

      {summaryQuery.isLoading ? (
        <SkeletonRows count={3} />
      ) : summary ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Items"
            value={summary.itemCount}
            hint="All items in the catalogue"
          />
          <StatCard
            label="Low stock"
            value={summary.lowStockCount}
            hint="Active items at or below reorder level"
          />
          <StatCard
            label="Outstanding issues"
            value={summary.outstandingCount}
            hint="Issues with units not yet returned"
          />
          <StatCard
            label="Purchase spend"
            value={formatRupees(summary.purchaseSpend)}
            hint={
              from || to ? 'In the selected date range' : 'All recorded purchases'
            }
          />
        </div>
      ) : summaryQuery.isError ? (
        <Card>
          <ErrorState
            title="Inventory summary unavailable"
            onRetry={() => void summaryQuery.refetch()}
          />
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle
            title="Low stock items"
            right={
              <Link
                to="/inventory/items"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent"
              >
                View all <ArrowUpRight className="size-3.5" />
              </Link>
            }
          />
          {lowStockQuery.isLoading ? (
            <SkeletonRows count={3} />
          ) : lowStockQuery.isError ? (
            <ErrorState
              title="Couldn't load low stock items"
              subtitle={friendlyErrorMessage(lowStockQuery.error)}
              onRetry={() => void lowStockQuery.refetch()}
            />
          ) : lowStockItems.length === 0 ? (
            <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Package className="size-4" aria-hidden="true" />
              No active item is at or below its reorder level.
            </p>
          ) : (
            <ul className="divide-y divide-muted">
              {lowStockItems.map((item) => (
                <li key={item.id}>
                  <Link
                    to={`/inventory/items/${item.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-accent"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-primary">
                        {item.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.category?.name ?? 'Uncategorised'}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-destructive">
                      <AlertTriangle className="size-3.5" aria-hidden="true" />
                      {item.quantity} / {item.reorderLevel} {item.unit}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <SectionTitle
            title="Outstanding issues"
            right={
              <Link
                to="/inventory/outstanding"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent"
              >
                View all <ArrowUpRight className="size-3.5" />
              </Link>
            }
          />
          {outstandingQuery.isLoading ? (
            <SkeletonRows count={3} />
          ) : outstandingQuery.isError ? (
            <ErrorState
              title="Couldn't load outstanding issues"
              subtitle={friendlyErrorMessage(outstandingQuery.error)}
              onRetry={() => void outstandingQuery.refetch()}
            />
          ) : outstanding.length === 0 ? (
            <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <RotateCcw className="size-4" aria-hidden="true" />
              Everything issued has been returned.
            </p>
          ) : (
            <ul className="divide-y divide-muted">
              {outstanding.slice(0, 5).map((issue) => (
                <li
                  key={issue.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-primary">
                      {issue.item.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {issue.issuedTo?.details?.name ??
                        issue.location?.name ??
                        '—'}
                    </span>
                  </span>
                  <span className="text-xs font-semibold text-destructive">
                    {issue.remainingQuantity ?? 0} {issue.item.unit} out
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <IndianRupee className="size-3.5" aria-hidden="true" />
            Purchases are recorded per item, with optional unit cost and bill
            details.
          </div>
        </Card>
      </div>
    </div>
  );
}
