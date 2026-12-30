import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  PackagePlus,
  Search,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useInventoryCategories,
  useInventoryItems,
} from '@/hooks/useInventory';
import {
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  Pill,
  Select,
} from '@/components/ui/Primitives';
import {
  EmptyState,
  ErrorState,
  SkeletonRows,
} from '@/components/ui/Feedback';
import { InventoryItemFormModal } from '@/components/inventory/InventoryItemFormModal';
import { friendlyErrorMessage } from '@/lib/queryRetry';

const PAGE_SIZE = 20;

export default function InventoryItemsPage() {
  usePageTitle('Inventory items');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'active' | 'all' | 'inactive'>(
    'active',
  );
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const categoriesQuery = useInventoryCategories(true);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );

  const query = useMemo(
    () => ({
      ...(search ? { search } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(lowStockOnly ? { lowStock: true } : {}),
      ...(activeFilter === 'all' ? {} : { active: activeFilter === 'active' }),
      page,
      pageSize: PAGE_SIZE,
    }),
    [search, categoryId, lowStockOnly, activeFilter, page],
  );
  const itemsQuery = useInventoryItems(query);
  const items = itemsQuery.data?.items ?? [];
  const total = itemsQuery.data?.total ?? 0;
  const totalPages = itemsQuery.data?.totalPages ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Items"
        subtitle="Stock is adjusted through purchases, issues, returns, write-offs and stock adjustments."
        right={
          <Button icon={PackagePlus} onClick={() => setCreating(true)}>
            Add item
          </Button>
        }
      />

      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {notice}
        </div>
      ) : null}

      <Card>
        <div className="grid gap-3 md:grid-cols-4">
          <div>
            <FieldLabel htmlFor="inventory-search">Search</FieldLabel>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle"
              />
              <Input
                id="inventory-search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Name or location"
                className="pl-9"
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="inventory-category-filter">Category</FieldLabel>
            <Select
              id="inventory-category-filter"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="inventory-active-filter">Status</FieldLabel>
            <Select
              id="inventory-active-filter"
              value={activeFilter}
              onChange={(event) => {
                setActiveFilter(
                  event.target.value as 'active' | 'all' | 'inactive',
                );
                setPage(1);
              }}
            >
              <option value="active">Active items</option>
              <option value="all">All items</option>
              <option value="inactive">Inactive items</option>
            </Select>
          </div>
          <div className="flex items-end">
            <label className="flex h-12 items-center gap-2 text-sm font-medium text-label">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(event) => {
                  setLowStockOnly(event.target.checked);
                  setPage(1);
                }}
                className="size-4 rounded border-border"
              />
              Low stock only
            </label>
          </div>
        </div>
      </Card>

      {itemsQuery.isLoading ? (
        <SkeletonRows count={6} />
      ) : itemsQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load items"
            subtitle={friendlyErrorMessage(itemsQuery.error)}
            onRetry={() => void itemsQuery.refetch()}
          />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            title="No items match these filters"
            subtitle="Add an item, then record opening stock with an adjustment or a purchase."
            action={
              <Button icon={PackagePlus} onClick={() => setCreating(true)}>
                Add item
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">In stock</th>
                  <th className="px-4 py-3 text-right">Reorder level</th>
                  <th className="px-4 py-3">Flags</th>
                  <th className="px-4 py-3">Location</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-muted last:border-b-0"
                  >
                    <td className="px-4 py-3">
                      <Link
                        to={`/inventory/items/${item.id}`}
                        className="font-semibold text-primary hover:text-accent"
                      >
                        {item.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.category?.name ?? 'Uncategorised'}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {item.reorderLevel} {item.unit}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {item.isLowStock ? (
                          <Pill label="Low stock" color="#DC2626" />
                        ) : null}
                        {item.isReturnable ? (
                          <Pill label="Returnable" color="#2563EB" />
                        ) : null}
                        {!item.isActive ? (
                          <Pill label="Inactive" color="#6B7280" />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.location ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-muted px-4 py-3 text-xs text-muted-foreground">
            <span>
              Showing {items.length} of {total} item{total === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                icon={ChevronLeft}
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <span className="tabular-nums">
                Page {page} of {Math.max(totalPages, 1)}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {creating ? (
        <InventoryItemFormModal
          item={null}
          categories={categories}
          onClose={() => setCreating(false)}
          onSaved={(message) => setNotice(message)}
        />
      ) : null}
    </div>
  );
}
