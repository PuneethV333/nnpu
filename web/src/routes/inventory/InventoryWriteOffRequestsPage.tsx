import { useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuth } from '@/hooks/useAuth';
import {
  useApproveWriteOffRequest,
  useRejectWriteOffRequest,
  useWriteOffRequests,
} from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  IconButton,
  PageHeader,
  Pill,
  PillTabs,
  Textarea,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { formatInventoryDateTime } from '@/lib/inventory';
import type {
  InventoryWriteOffRequest,
  InventoryWriteOffRequestStatus,
} from '@/types/inventory';

type StatusFilter = 'All' | InventoryWriteOffRequestStatus;

const STATUS_COLOR: Record<InventoryWriteOffRequestStatus, string> = {
  Pending: '#D97706',
  Approved: '#16A34A',
  Rejected: '#DC2626',
};

const DecisionModal = ({
  request,
  mode,
  onClose,
  onSuccess,
}: {
  request: InventoryWriteOffRequest;
  mode: 'approve' | 'reject';
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const approve = useApproveWriteOffRequest();
  const reject = useRejectWriteOffRequest();
  const saving = approve.isPending || reject.isPending;

  const submit = async () => {
    setError(null);
    const trimmed = note.trim();
    if (mode === 'reject' && !trimmed) {
      setError('A note is required to reject a write-off request.');
      return;
    }
    try {
      if (mode === 'approve') {
        await approve.mutateAsync({
          id: request.id,
          body: trimmed ? { note: trimmed } : {},
        });
        onSuccess(
          `Approved write-off of ${request.quantity} ${request.item.unit} of ${request.item.name}.`,
        );
      } else {
        await reject.mutateAsync({ id: request.id, body: { note: trimmed } });
        onSuccess(
          `Rejected write-off of ${request.quantity} ${request.item.unit} of ${request.item.name}.`,
        );
      }
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    }
  };

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title={
        mode === 'approve' ? 'Approve write-off request' : 'Reject write-off request'
      }
      subtitle={`${request.location.name} · ${request.quantity} ${request.item.unit} of ${request.item.name}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant={mode === 'reject' ? 'danger' : 'primary'}
            loading={saving}
            onClick={submit}
          >
            {mode === 'approve' ? 'Approve' : 'Reject'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't decide this request">
            {error}
          </Banner>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Reported by {request.requestedBy.name ?? 'a teacher'}: “{request.reason}”
        </p>
        {mode === 'approve' ? (
          <p className="text-sm text-muted-foreground">
            Approving writes off {request.quantity} {request.item.unit} from{' '}
            {request.location.name}. Stock is checked again before applying.
          </p>
        ) : null}
        <div>
          <FieldLabel htmlFor="write-off-decision-note">
            {mode === 'reject' ? 'Reason for rejection' : 'Note (optional)'}
          </FieldLabel>
          <Textarea
            id="write-off-decision-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={saving}
            placeholder={
              mode === 'reject'
                ? 'Not actually broken; return to store instead'
                : 'Confirmed with lab assistant'
            }
          />
        </div>
      </div>
    </Modal>
  );
};

export default function InventoryWriteOffRequestsPage() {
  usePageTitle('Write-off requests');
  const { user } = useAuth();
  const [filter, setFilter] = useState<StatusFilter>('Pending');
  const params = filter === 'All' ? {} : { status: filter };
  const query = useWriteOffRequests(params);
  const requests = query.data ?? [];
  const [notice, setNotice] = useState<string | null>(null);
  const [decision, setDecision] = useState<{
    request: InventoryWriteOffRequest;
    mode: 'approve' | 'reject';
  } | null>(null);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Write-off requests"
        subtitle="Approve or reject broken/lost item reports from lab in-charges."
        right={
          <IconButton
            label="Refresh requests"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw
              className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </IconButton>
        }
      />

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}

      <PillTabs
        options={[
          { value: 'Pending', label: 'Pending' },
          { value: 'Approved', label: 'Approved' },
          { value: 'Rejected', label: 'Rejected' },
          { value: 'All', label: 'All' },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {query.isLoading ? (
        <SkeletonRows count={4} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load write-off requests"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : requests.length === 0 ? (
        <Card>
          <EmptyState
            icon={Check}
            title={
              filter === 'Pending'
                ? 'No pending write-off requests'
                : 'No write-off requests'
            }
            subtitle="Requests submitted by lab in-charges will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((request) => {
            const ownRequest = request.requestedBy.id === user?.id;
            return (
              <Card key={request.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold text-primary">
                      {request.quantity} {request.item.unit} of {request.item.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {request.location.name} ({request.location.type}) ·
                      Reported by {request.requestedBy.name ?? 'Unknown'} ·{' '}
                      {formatInventoryDateTime(request.createdAt)}
                    </p>
                  </div>
                  <Pill
                    label={request.status}
                    color={STATUS_COLOR[request.status]}
                  />
                </div>
                <p className="mt-2 text-sm text-label">{request.reason}</p>
                {request.decidedBy ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {request.status} by {request.decidedBy.name ?? 'Unknown'}
                    {request.decidedAt
                      ? ` on ${formatInventoryDateTime(request.decidedAt)}`
                      : ''}
                    {request.decisionNote ? ` — ${request.decisionNote}` : ''}
                  </p>
                ) : null}
                {request.status === 'Pending' ? (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    {ownRequest ? (
                      <span className="text-xs text-muted-foreground">
                        You cannot decide your own request.
                      </span>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          variant="danger"
                          icon={X}
                          onClick={() =>
                            setDecision({ request, mode: 'reject' })
                          }
                        >
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          icon={Check}
                          onClick={() =>
                            setDecision({ request, mode: 'approve' })
                          }
                        >
                          Approve
                        </Button>
                      </>
                    )}
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      {decision ? (
        <DecisionModal
          request={decision.request}
          mode={decision.mode}
          onClose={() => setDecision(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
    </div>
  );
}
