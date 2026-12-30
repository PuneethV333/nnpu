import React, { useState } from 'react';
import { Text, View } from 'react-native';
import {
  Banner,
  BottomSheet,
  Field,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  useApproveWriteOffRequest,
  useRejectWriteOffRequest,
} from '@/src/hooks/useInventory';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import type { InventoryWriteOffRequest } from '@/src/types/inventory';

export const WriteOffDecisionSheet = ({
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
    <BottomSheet
      title={
        mode === 'approve'
          ? 'Approve write-off request'
          : 'Reject write-off request'
      }
      subtitle={`${request.location.name} · ${request.quantity} ${request.item.unit} of ${request.item.name}`}
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't decide this request">
            {error}
          </Banner>
        </View>
      ) : null}
      <Text className="mb-3 text-sm text-gray-600">
        Reported by {request.requestedBy.name ?? 'a teacher'}: “{request.reason}”
      </Text>
      {mode === 'approve' ? (
        <Text className="mb-3 text-sm text-gray-600">
          Approving writes off {request.quantity} {request.item.unit} from{' '}
          {request.location.name}. Stock is checked again before applying.
        </Text>
      ) : null}
      <Field
        label={mode === 'reject' ? 'Reason for rejection' : 'Note (optional)'}
        value={note}
        onChangeText={setNote}
        editable={!saving}
        placeholder={
          mode === 'reject'
            ? 'Not actually broken; return to store instead'
            : 'Confirmed with lab assistant'
        }
        multiline
      />
      <PrimaryButton
        label={mode === 'approve' ? 'Approve' : 'Reject'}
        tone={mode === 'reject' ? 'red' : undefined}
        onPress={submit}
        loading={saving}
        disabled={saving}
      />
    </BottomSheet>
  );
};
