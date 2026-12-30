import React, { useState } from 'react';
import { View } from 'react-native';
import {
  Banner,
  BottomSheet,
  Field,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { useCreateWriteOffRequest } from '@/src/hooks/useInventory';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { newRequestId, parsePositiveInt } from '@/src/libs/inventory';
import type {
  InventoryInChargeRoom,
  InventoryInChargeRoomItem,
} from '@/src/types/inventory';

export const WriteOffRequestSheet = ({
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
  // Reuse one id across retries of this form session.
  const [requestId] = useState(() => newRequestId());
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
    <BottomSheet
      title="Report broken or lost item"
      subtitle={`${room.name} · ${item.name}`}
      onClose={() => {
        if (!createRequest.isPending) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't submit this report">
            {error}
          </Banner>
        </View>
      ) : null}
      <Field
        label={`Quantity (${item.unit}) — ${item.quantity} held`}
        value={quantity}
        onChangeText={setQuantity}
        editable={!createRequest.isPending}
        keyboardType="number-pad"
      />
      <Field
        label="What happened?"
        value={reason}
        onChangeText={setReason}
        editable={!createRequest.isPending}
        placeholder="Broken beyond repair"
        multiline
      />
      <PrimaryButton
        label="Submit request"
        onPress={submit}
        loading={createRequest.isPending}
        disabled={createRequest.isPending}
      />
    </BottomSheet>
  );
};
