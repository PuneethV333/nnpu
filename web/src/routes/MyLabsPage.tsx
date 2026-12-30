import { useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { PackageX } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useCanAccessInChargeLabs, useMyLabs, useMyWriteOffRequests } from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  Pill,
  SectionTitle,
  StatCard,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { WriteOffRequestModal } from '@/components/inventory/WriteOffRequestModal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  formatInventoryDateTime,
  formatStudentSection,
} from '@/lib/inventory';
import { formatRupees } from '@/lib/library';
import type {
  InventoryInChargeRoom,
  InventoryInChargeRoomItem,
  InventoryWriteOffRequestStatus,
} from '@/types/inventory';

const STATUS_COLOR: Record<InventoryWriteOffRequestStatus, string> = {
  Pending: '#D97706',
  Approved: '#16A34A',
  Rejected: '#DC2626',
};

export default function MyLabsPage() {
  usePageTitle('My Labs');
  const allowed = useCanAccessInChargeLabs();
  const labsQuery = useMyLabs(allowed);
  const requestsQuery = useMyWriteOffRequests(allowed);
  const [notice, setNotice] = useState<string | null>(null);
  const [target, setTarget] = useState<{
    room: InventoryInChargeRoom;
    item: InventoryInChargeRoomItem;
  } | null>(null);

  const labs = useMemo(() => labsQuery.data ?? [], [labsQuery.data]);
  const requests = useMemo(
    () => requestsQuery.data ?? [],
    [requestsQuery.data],
  );

  if (!allowed) return <Navigate to="/home" replace />;

  const pendingCount = requests.filter((r) => r.status === 'Pending').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Labs"
        subtitle="Rooms you are in charge of. Report broken or lost items for approval."
      />

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Labs assigned" value={labs.length} />
        <StatCard
          label="Items held"
          value={labs.reduce((total, room) => total + room.totalUnits, 0)}
        />
        <StatCard label="Pending requests" value={pendingCount} />
      </div>

      <SectionTitle title="Rooms" />
      {labsQuery.isLoading ? (
        <SkeletonRows count={4} />
      ) : labsQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load your labs"
            subtitle={friendlyErrorMessage(labsQuery.error)}
            onRetry={() => void labsQuery.refetch()}
          />
        </Card>
      ) : labs.length === 0 ? (
        <Card>
          <EmptyState
            icon={PackageX}
            title="No labs assigned"
            subtitle="An admin has not put you in charge of any room yet."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {labs.map((room) => (
            <Card key={room.id}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-primary">
                    {room.name}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {room.type} · {room.itemCount} item
                    {room.itemCount === 1 ? '' : 's'} · {room.totalUnits} unit
                    {room.totalUnits === 1 ? '' : 's'}
                  </p>
                </div>
                <Pill
                  label={room.isActive ? 'Active' : 'Inactive'}
                  color={room.isActive ? '#16A34A' : '#6B7280'}
                />
              </div>
              {room.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nothing is currently held in this room.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[460px] text-left text-sm">
                    <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                      <tr>
                        <th className="px-3 py-2">Item</th>
                        <th className="px-3 py-2 text-right">Count</th>
                        <th className="px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {room.items.map((item) => (
                        <tr
                          key={`${room.id}-${item.itemId}`}
                          className="border-b border-muted last:border-b-0"
                        >
                          <td className="px-3 py-3 font-medium text-primary">
                            {item.name}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold tabular-nums">
                            {item.quantity} {item.unit}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={PackageX}
                              onClick={() => setTarget({ room, item })}
                            >
                              Report broken/lost
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <SectionTitle title="My requests" />
      {requestsQuery.isLoading ? (
        <SkeletonRows count={3} />
      ) : requestsQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load your requests"
            subtitle={friendlyErrorMessage(requestsQuery.error)}
            onRetry={() => void requestsQuery.refetch()}
          />
        </Card>
      ) : requests.length === 0 ? (
        <Card>
          <EmptyState
            icon={PackageX}
            title="No write-off requests yet"
            subtitle="Reports you submit for your rooms will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((request) => (
            <Card key={request.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-primary">
                    {request.quantity} {request.item.unit} of {request.item.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {request.location.name} ·{' '}
                    {formatInventoryDateTime(request.createdAt)}
                  </p>
                </div>
                <Pill
                  label={request.status}
                  color={STATUS_COLOR[request.status]}
                />
              </div>
              <p className="mt-2 text-sm text-label">{request.reason}</p>
              {request.proposedFine ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Proposed fine: {request.proposedFine.student.name ?? 'Unnamed student'} ·{' '}
                  {formatStudentSection(request.proposedFine.student.section)} ·{' '}
                  {formatRupees(request.proposedFine.amount)}
                </p>
              ) : null}
              {request.decisionNote ? (
                <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                  Decision note: {request.decisionNote}
                </p>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {target ? (
        <WriteOffRequestModal
          room={target.room}
          item={target.item}
          onClose={() => setTarget(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
    </div>
  );
}
