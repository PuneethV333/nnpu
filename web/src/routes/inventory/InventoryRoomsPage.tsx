import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Plus } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useInventoryLocations } from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  Pill,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { InventoryLocationFormModal } from '@/components/inventory/InventoryRoomModals';
import { friendlyErrorMessage } from '@/lib/queryRetry';

export default function InventoryRoomsPage() {
  usePageTitle('Rooms & labs');
  const query = useInventoryLocations(true);
  const locations = query.data ?? [];
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rooms & labs"
        subtitle="Track returnable items placed in classrooms, labs and offices."
        right={
          <Button icon={Plus} onClick={() => setCreating(true)}>
            Add room
          </Button>
        }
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
            title="Couldn't load rooms"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : locations.length === 0 ? (
        <Card>
          <EmptyState
            icon={MapPin}
            title="No rooms yet"
            subtitle="Add a classroom, lab or office to start placing items."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                <tr>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">In charge</th>
                  <th className="px-4 py-3 text-right">Different items</th>
                  <th className="px-4 py-3 text-right">Total units</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {locations.map((location) => (
                  <tr
                    key={location.id}
                    className="border-b border-muted last:border-b-0"
                  >
                    <td className="px-4 py-3">
                      <Link
                        to={`/inventory/rooms/${location.id}`}
                        className="font-semibold text-primary hover:text-accent"
                      >
                        {location.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {location.type}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {location.inCharge?.name ?? 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {location.itemCount}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {location.totalUnits}
                    </td>
                    <td className="px-4 py-3">
                      <Pill
                        label={location.isActive ? 'Active' : 'Inactive'}
                        color={location.isActive ? '#16A34A' : '#6B7280'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {creating ? (
        <InventoryLocationFormModal
          onClose={() => setCreating(false)}
          onSaved={(message) => setNotice(message)}
        />
      ) : null}
    </div>
  );
}
