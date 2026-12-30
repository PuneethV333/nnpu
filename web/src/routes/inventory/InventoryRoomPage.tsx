import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  Edit3,
  PackagePlus,
  PackageX,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useDeactivateInventoryLocation,
  useInventoryLocation,
  useInventoryLocations,
  useReactivateInventoryLocation,
} from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  Pill,
  StatCard,
} from '@/components/ui/Primitives';
import { ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';
import {
  InventoryLocationFormModal,
  InventoryRoomActionModal,
  type RoomActionMode,
} from '@/components/inventory/InventoryRoomModals';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import type {
  InventoryLocationItem,
} from '@/types/inventory';

export default function InventoryRoomPage() {
  const { locationId = '' } = useParams();
  const query = useInventoryLocation(locationId);
  const locationsQuery = useInventoryLocations(true);
  const location = query.data;
  usePageTitle(location?.name ?? 'Room');

  const locations = useMemo(
    () => locationsQuery.data ?? [],
    [locationsQuery.data],
  );
  const deactivate = useDeactivateInventoryLocation();
  const reactivate = useReactivateInventoryLocation();

  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmActive, setConfirmActive] = useState<
    'deactivate' | 'reactivate' | null
  >(null);
  const [roomAction, setRoomAction] = useState<{
    mode: RoomActionMode;
    item?: InventoryLocationItem;
  } | null>(null);

  if (query.isLoading) {
    return <SkeletonRows count={6} />;
  }

  if (query.isError || !location) {
    return (
      <Card>
        <ErrorState
          title="Room not found"
          subtitle={
            query.isError
              ? friendlyErrorMessage(query.error)
              : 'This room may have been removed.'
          }
          onRetry={() => void query.refetch()}
        />
        <div className="mt-2 text-center">
          <Link
            to="/inventory/rooms"
            className="text-sm font-semibold text-accent"
          >
            Back to rooms
          </Link>
        </div>
      </Card>
    );
  }

  const onConfirmActive = () => {
    if (!confirmActive) return;
    setActionError(null);
    const mutation =
      confirmActive === 'deactivate' ? deactivate : reactivate;
    mutation.mutate(location.id, {
      onSuccess: () => {
        setNotice(
          confirmActive === 'deactivate'
            ? `${location.name} deactivated.`
            : `${location.name} reactivated.`,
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
          to="/inventory/rooms"
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-accent"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to rooms
        </Link>
      </div>

      <PageHeader
        title={location.name}
        subtitle={`${location.type} · ${
          location.isActive ? 'Active' : 'Inactive'
        }`}
        right={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon={Edit3}
              onClick={() => setEditing(true)}
            >
              Edit room
            </Button>
            {location.isActive ? (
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
                icon={RotateCcw}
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
        <Banner tone="danger" title="Couldn't update this room">
          {actionError}
        </Banner>
      ) : null}
      {!location.isActive ? (
        <Banner tone="info" title="Inactive room">
          Items cannot be placed or moved into this room while it is inactive.
          Reactivate it to use it again.
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard
          label="Status"
          value={
            <Pill
              label={location.isActive ? 'Active' : 'Inactive'}
              color={location.isActive ? '#16A34A' : '#6B7280'}
            />
          }
        />
        <StatCard
          label="Lab in-charge"
          value={location.inCharge?.name ?? 'Unassigned'}
        />
        <StatCard label="Different items" value={location.itemCount} />
        <StatCard label="Total units held" value={location.totalUnits} />
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-primary">
              Items in this room
            </h2>
            <p className="text-xs text-muted-foreground">
              Send items back to the store, move them to another room, or write
              off broken or lost units.
            </p>
          </div>
          <Button
            icon={PackagePlus}
            disabled={!location.isActive}
            onClick={() => setRoomAction({ mode: 'place' })}
          >
            Place item
          </Button>
        </div>

        {location.items.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">
            Nothing is currently held in this room.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2 text-right">Held</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {location.items.map((item) => (
                  <tr
                    key={item.itemId}
                    className="border-b border-muted last:border-b-0"
                  >
                    <td className="px-3 py-3">
                      <Link
                        to={`/inventory/items/${item.itemId}`}
                        className="font-semibold text-primary hover:text-accent"
                      >
                        {item.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {item.category?.name ?? 'Uncategorised'}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Undo2}
                          onClick={() =>
                            setRoomAction({ mode: 'send-back', item })
                          }
                        >
                          Send back
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={ArrowRightLeft}
                          onClick={() => setRoomAction({ mode: 'move', item })}
                        >
                          Move
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          icon={PackageX}
                          onClick={() =>
                            setRoomAction({ mode: 'write-off', item })
                          }
                        >
                          Write off
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing ? (
        <InventoryLocationFormModal
          location={location}
          onClose={() => setEditing(false)}
          onSaved={(message) => setNotice(message)}
        />
      ) : null}
      {roomAction ? (
        <InventoryRoomActionModal
          mode={roomAction.mode}
          location={location}
          item={
            roomAction.item
              ? {
                  id: roomAction.item.itemId,
                  name: roomAction.item.name,
                  unit: roomAction.item.unit,
                }
              : undefined
          }
          destinations={locations}
          onClose={() => setRoomAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}

      <ConfirmDialog
        open={!!confirmActive}
        title={
          confirmActive === 'deactivate' ? 'Deactivate room' : 'Reactivate room'
        }
        message={
          confirmActive === 'deactivate'
            ? `Deactivate ${location.name}? A room still holding items or with pending write-off requests cannot be deactivated.`
            : `Reactivate ${location.name}? Items can be placed or moved into it again.`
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
