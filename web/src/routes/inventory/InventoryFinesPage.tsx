import { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, HandCoins } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useInventoryFines,
  usePayInventoryFine,
  useWaiveInventoryFine,
} from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  PageHeader,
  Pill,
  PillTabs,
  StatCard,
  Textarea,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  formatInventoryDateTime,
  formatStudentSection,
  inventoryFineStatusTone,
} from '@/lib/inventory';
import { formatRupees } from '@/lib/library';
import type { InventoryFineStatus, InventoryStaffFine } from '@/types/inventory';

type StatusFilter = InventoryFineStatus | 'All';

export default function InventoryFinesPage() {
  usePageTitle('Inventory fines');
  const [status, setStatus] = useState<StatusFilter>('Pending');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [paying, setPaying] = useState<InventoryStaffFine | null>(null);
  const [waiving, setWaiving] = useState<InventoryStaffFine | null>(null);
  const [waiveNote, setWaiveNote] = useState('');
  const [waiveError, setWaiveError] = useState<string | null>(null);

  const params = useMemo(
    () => (status === 'All' ? {} : { status }),
    [status],
  );
  const query = useInventoryFines(params);
  const fines = query.data?.items ?? [];
  const totalDue = query.data?.totalDue ?? 0;
  const payMutation = usePayInventoryFine();
  const waiveMutation = useWaiveInventoryFine();

  const submitPay = async () => {
    if (!paying) return;
    setActionError(null);
    setNotice(null);
    try {
      const settled = await payMutation.mutateAsync({ id: paying.id });
      setPaying(null);
      setNotice(
        `Recorded cash payment of ${formatRupees(settled.amount)} from ${
          settled.student.name ?? 'student'
        }.`,
      );
    } catch (err) {
      setActionError(friendlyErrorMessage(err));
    }
  };

  const openWaive = (fine: InventoryStaffFine) => {
    setActionError(null);
    setNotice(null);
    setWaiveNote('');
    setWaiveError(null);
    setWaiving(fine);
  };

  const submitWaive = async () => {
    if (!waiving) return;
    setWaiveError(null);
    const note = waiveNote.trim();
    if (!note) {
      setWaiveError('A note is required to waive a fine.');
      return;
    }
    try {
      const settled = await waiveMutation.mutateAsync({
        id: waiving.id,
        body: { note },
      });
      setWaiving(null);
      setNotice(
        `Waived ${formatRupees(settled.amount)} fine for ${
          settled.student.name ?? 'student'
        }.`,
      );
    } catch (err) {
      setWaiveError(friendlyErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory fines"
        subtitle="Cash is collected at the counter. Mark a fine paid when cash is received, or waive it with a required note."
      />

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}
      {actionError ? (
        <Banner tone="danger" title="Action failed">
          {actionError}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard
          label="Total pending due"
          value={formatRupees(totalDue)}
          hint="All pending inventory fines"
        />
        <StatCard
          label="Fines in this view"
          value={fines.length}
          hint={status === 'All' ? 'All statuses' : status}
        />
      </div>

      <PillTabs<StatusFilter>
        options={[
          { value: 'Pending', label: 'Pending' },
          { value: 'Paid', label: 'Paid' },
          { value: 'Waived', label: 'Waived' },
          { value: 'All', label: 'All' },
        ]}
        value={status}
        onChange={setStatus}
      />

      {query.isLoading ? (
        <SkeletonRows count={6} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load inventory fines"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : fines.length === 0 ? (
        <Card>
          <EmptyState
            icon={Banknote}
            title="No fines in this view"
            subtitle="Try another status filter."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Write-off</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Recorded</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-muted">
                {fines.map((fine) => (
                  <tr key={fine.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-primary">
                        {fine.student.name ?? 'Unnamed student'}
                      </p>
                      <p className="text-xs text-subtle">
                        {fine.student.authId ?? 'No admission ID'} ·{' '}
                        {formatStudentSection(fine.student.section)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-label">
                        {fine.writeOffRequest.quantity}{' '}
                        {fine.writeOffRequest.item.unit} of{' '}
                        {fine.writeOffRequest.item.name}
                      </p>
                      <p className="text-xs text-subtle">
                        {fine.writeOffRequest.location.name} ·{' '}
                        {fine.writeOffRequest.reason}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-bold text-primary">
                      {formatRupees(fine.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <Pill
                        label={fine.status}
                        color={inventoryFineStatusTone[fine.status]}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatInventoryDateTime(fine.createdAt)}
                      {fine.settledAt ? (
                        <span className="block">
                          Settled {formatInventoryDateTime(fine.settledAt)}
                          {fine.settledBy?.name
                            ? ` by ${fine.settledBy.name}`
                            : ''}
                        </span>
                      ) : null}
                      {fine.note ? (
                        <span className="block text-label">
                          Note: {fine.note}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {fine.status === 'Pending' ? (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            size="sm"
                            icon={CheckCircle2}
                            onClick={() => setPaying(fine)}
                          >
                            Mark as paid (cash received)
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={HandCoins}
                            onClick={() => openWaive(fine)}
                          >
                            Waive
                          </Button>
                        </div>
                      ) : (
                        <p className="text-right text-xs text-subtle">—</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={!!paying}
        title="Mark fine as paid"
        message={
          paying
            ? `Confirm cash received: ${formatRupees(paying.amount)} from ${
                paying.student.name ?? 'this student'
              } for ${paying.writeOffRequest.quantity} ${
                paying.writeOffRequest.item.unit
              } of ${paying.writeOffRequest.item.name}?`
            : undefined
        }
        confirmLabel="Mark as paid (cash received)"
        loading={payMutation.isPending}
        onConfirm={() => void submitPay()}
        onClose={() => !payMutation.isPending && setPaying(null)}
      />

      <Modal
        open={!!waiving}
        onClose={() => !waiveMutation.isPending && setWaiving(null)}
        title="Waive fine"
        subtitle={
          waiving
            ? `${formatRupees(waiving.amount)} · ${
                waiving.student.name ?? 'Student'
              }`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setWaiving(null)}
              disabled={waiveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              loading={waiveMutation.isPending}
              onClick={() => void submitWaive()}
            >
              Waive fine
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {waiveError ? (
            <Banner tone="danger" title="Couldn't waive this fine">
              {waiveError}
            </Banner>
          ) : null}
          <div>
            <FieldLabel htmlFor="inventory-waive-note">
              Reason for waiving
            </FieldLabel>
            <Textarea
              id="inventory-waive-note"
              placeholder="Required — e.g. approved by principal"
              value={waiveNote}
              onChange={(event) => setWaiveNote(event.target.value)}
              disabled={waiveMutation.isPending}
              autoFocus
            />
            <p className="mt-1 text-xs text-muted-foreground">
              A note is required and is stored with the fine.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
