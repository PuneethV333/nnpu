import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useInventoryItems,
  useInventoryLocations,
  useInventoryStaff,
  useInventoryTransactions,
} from '@/hooks/useInventory';
import {
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  Select,
} from '@/components/ui/Primitives';
import { ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { InventoryTransactionTable } from '@/components/inventory/InventoryTransactionTable';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import type { InventoryTransactionType } from '@/types/inventory';

const PAGE_SIZE = 20;
const TYPES: InventoryTransactionType[] = [
  'Purchase',
  'Issue',
  'Return',
  'WriteOff',
  'Adjustment',
];

export default function InventoryHistoryPage() {
  usePageTitle('Inventory history');
  const [itemId, setItemId] = useState('');
  const [type, setType] = useState<'' | InventoryTransactionType>('');
  const [personId, setPersonId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const itemsQuery = useInventoryItems({ page: 1, pageSize: 100 });
  const staffQuery = useInventoryStaff(true);
  const locationsQuery = useInventoryLocations(true);
  const items = itemsQuery.data?.items ?? [];
  const staff = staffQuery.data ?? [];
  const locations = locationsQuery.data ?? [];

  const params = useMemo(
    () => ({
      ...(itemId ? { itemId } : {}),
      ...(type ? { type } : {}),
      ...(personId ? { personId } : {}),
      ...(locationId ? { locationId } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      page,
      pageSize: PAGE_SIZE,
    }),
    [itemId, type, personId, locationId, from, to, page],
  );
  const query = useInventoryTransactions(params);
  const transactions = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = query.data?.totalPages ?? 0;
  const hasFilters = Boolean(
    itemId || type || personId || locationId || from || to,
  );

  const clearFilters = () => {
    setItemId('');
    setType('');
    setPersonId('');
    setLocationId('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="History"
        subtitle="Every stock movement across the inventory, newest first."
      />

      <Card>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div>
            <FieldLabel htmlFor="history-item">Item</FieldLabel>
            <Select
              id="history-item"
              value={itemId}
              onChange={(event) => {
                setItemId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All items</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="history-type">Type</FieldLabel>
            <Select
              id="history-type"
              value={type}
              onChange={(event) => {
                setType(event.target.value as '' | InventoryTransactionType);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              {TYPES.map((option) => (
                <option key={option} value={option}>
                  {option === 'WriteOff' ? 'Write-off' : option}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="history-person">Person</FieldLabel>
            <Select
              id="history-person"
              value={personId}
              onChange={(event) => {
                setPersonId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Anyone</option>
              {staff.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name ?? 'Unnamed staff'}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Matches issued-to or recorded-by.
            </p>
          </div>
          <div>
            <FieldLabel htmlFor="history-room">Room</FieldLabel>
            <Select
              id="history-room"
              value={locationId}
              onChange={(event) => {
                setLocationId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All rooms</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="history-from">From</FieldLabel>
            <Input
              id="history-from"
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <FieldLabel htmlFor="history-to">To</FieldLabel>
            <Input
              id="history-to"
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        {hasFilters ? (
          <div className="mt-3">
            <Button
              size="sm"
              variant="secondary"
              icon={RotateCcw}
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          </div>
        ) : null}
      </Card>

      {query.isLoading ? (
        <SkeletonRows count={6} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load inventory history"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : (
        <>
          <InventoryTransactionTable
            transactions={transactions}
            emptyTitle="No transactions match these filters"
            emptySubtitle="Try a wider date range or clear the filters."
          />
          {total > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Showing {transactions.length} of {total} transaction
                {total === 1 ? '' : 's'}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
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
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
