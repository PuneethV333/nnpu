import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import {
  Banner,
  Button,
  FieldLabel,
  Input,
  Textarea,
} from '@/components/ui/Primitives';
import {
  FineConfirmSummary,
  FineStudentSelector,
  type FineDraft,
} from '@/components/inventory/FineStudentSelector';
import { useCreateWriteOffRequest } from '@/hooks/useInventory';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  newRequestId,
  parsePositiveInt,
} from '@/lib/inventory';
import { formatRupees } from '@/lib/library';
import type {
  InventoryInChargeRoom,
  InventoryInChargeRoomItem,
  InventoryStudentSearchResult,
} from '@/types/inventory';

export const WriteOffRequestModal = ({
  room,
  item,
  onClose,
  onSuccess,
}: {
  room: InventoryInChargeRoom;
  item: InventoryInChargeRoomItem;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  // One id per open form so a retry after a dropped response reuses the same
  // request instead of creating a duplicate report.
  const [requestId] = useState(newRequestId);
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fineEnabled, setFineEnabled] = useState(false);
  const [fineDraft, setFineDraft] = useState<FineDraft>({
    student: null,
    amount: '',
  });
  const [pendingFine, setPendingFine] = useState<{
    student: InventoryStudentSearchResult;
    amount: number;
  } | null>(null);
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const createRequest = useCreateWriteOffRequest();

  const submit = async () => {
    setError(null);
    const parsed = parsePositiveInt(quantity);
    if (parsed === null) {
      setError('Quantity must be a whole number, at least 1.');
      return;
    }
    if (parsed > item.quantity) {
      setError(`Only ${item.quantity} ${item.unit} are held in this room.`);
      return;
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError('Explain what happened to the item.');
      return;
    }
    try {
      await createRequest.mutateAsync({
        locationId: room.id,
        itemId: item.itemId,
        quantity: parsed,
        reason: trimmedReason,
        requestId,
        ...(pendingFine
          ? {
              fine: {
                studentId: pendingFine.student.userId,
                amount: pendingFine.amount,
              },
            }
          : {}),
      });
      onSuccess(
        `Reported ${parsed} ${item.unit} of ${item.name} from ${room.name} for approval.${
          pendingFine
            ? ` Proposed a ${formatRupees(pendingFine.amount)} fine for ${
                pendingFine.student.name ?? 'student'
              }, created if approved.`
            : ''
        }`,
      );
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    }
  };

  const primaryAction = () => {
    setError(null);
    if (!fineEnabled) {
      setStep('form');
      setPendingFine(null);
      void submit();
      return;
    }
    if (!fineDraft.student) {
      setError('Select an active student to fine.');
      return;
    }
    const parsed = parsePositiveInt(fineDraft.amount);
    if (parsed === null) {
      setError('Fine amount must be a positive whole number of rupees.');
      return;
    }
    setPendingFine({ student: fineDraft.student, amount: parsed });
    setStep('confirm');
  };

  const confirming = step === 'confirm' && !!pendingFine;

  return (
    <Modal
      open
      onClose={() => !createRequest.isPending && onClose()}
      title={
        confirming ? 'Confirm proposed fine' : 'Report broken or lost item'
      }
      subtitle={`${room.name} · ${item.name}`}
      footer={
        <div className="flex justify-end gap-2">
          {confirming ? (
            <Button
              variant="secondary"
              onClick={() => setStep('form')}
              disabled={createRequest.isPending}
            >
              Back
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={onClose}
              disabled={createRequest.isPending}
            >
              Cancel
            </Button>
          )}
          <Button
            loading={createRequest.isPending}
            onClick={confirming ? () => void submit() : primaryAction}
          >
            {confirming
              ? 'Submit with fine'
              : fineEnabled
                ? 'Review fine'
                : 'Submit request'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't submit this report">
            {error}
          </Banner>
        ) : null}
        {confirming && pendingFine ? (
          <>
            <FineConfirmSummary
              student={pendingFine.student}
              amount={pendingFine.amount}
            />
            <p className="text-sm text-muted-foreground">
              Submitting reports {quantity} {item.unit} of {item.name} from{' '}
              {room.name}. The fine is created only if an admin or accountant
              approves this report; the student will be notified then.
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              This asks an admin or accountant to write off stock. Nothing
              changes until they approve it. Available now: {item.quantity}{' '}
              {item.unit}.
            </p>
            <div>
              <FieldLabel htmlFor="write-off-request-quantity">
                Quantity ({item.unit})
              </FieldLabel>
              <Input
                id="write-off-request-quantity"
                inputMode="numeric"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                disabled={createRequest.isPending}
              />
            </div>
            <div>
              <FieldLabel htmlFor="write-off-request-reason">
                What happened?
              </FieldLabel>
              <Textarea
                id="write-off-request-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={createRequest.isPending}
                placeholder="Broken beyond repair"
              />
            </div>
            <div className="space-y-3 rounded-2xl border border-muted p-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={fineEnabled}
                  onChange={(event) => {
                    setFineEnabled(event.target.checked);
                    setStep('form');
                    setPendingFine(null);
                    setError(null);
                  }}
                  disabled={createRequest.isPending}
                  className="mt-0.5 size-4 accent-accent"
                />
                <span>
                  <span className="block text-sm font-semibold text-primary">
                    Propose a student fine
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Optional. The admin sees this fine when reviewing the report
                    and it is created only if they approve.
                  </span>
                </span>
              </label>
              {fineEnabled ? (
                <FineStudentSelector
                  draft={fineDraft}
                  onChange={setFineDraft}
                  disabled={createRequest.isPending}
                  idPrefix="write-off-proposed-fine"
                />
              ) : null}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
