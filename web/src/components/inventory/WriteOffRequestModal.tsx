import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import {
  Banner,
  Button,
  FieldLabel,
  Input,
  Textarea,
} from '@/components/ui/Primitives';
import { useCreateWriteOffRequest } from '@/hooks/useInventory';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { newRequestId, parsePositiveInt } from '@/lib/inventory';
import type {
  InventoryInChargeRoom,
  InventoryInChargeRoomItem,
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
      });
      onSuccess(
        `Reported ${parsed} ${item.unit} of ${item.name} from ${room.name} for approval.`,
      );
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    }
  };

  return (
    <Modal
      open
      onClose={() => !createRequest.isPending && onClose()}
      title="Report broken or lost item"
      subtitle={`${room.name} · ${item.name}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={createRequest.isPending}
          >
            Cancel
          </Button>
          <Button loading={createRequest.isPending} onClick={submit}>
            Submit request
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
        <p className="text-sm text-muted-foreground">
          This asks an admin or accountant to write off stock. Nothing changes
          until they approve it. Available now: {item.quantity} {item.unit}.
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
          <FieldLabel htmlFor="write-off-request-reason">What happened?</FieldLabel>
          <Textarea
            id="write-off-request-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={createRequest.isPending}
            placeholder="Broken beyond repair"
          />
        </div>
      </div>
    </Modal>
  );
};
