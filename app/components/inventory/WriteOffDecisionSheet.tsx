import React, { useState } from 'react';
import { Text, View } from 'react-native';
import {
  Banner,
  BottomSheet,
  Field,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { FineConfirmSummary } from '@/components/inventory/FineStudentSelector';
import {
  useApproveWriteOffRequest,
  useRejectWriteOffRequest,
} from '@/src/hooks/useInventory';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { formatStudentSection } from '@/src/libs/inventory';
import { formatRupees } from '@/src/libs/library';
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
  const proposedFine = request.proposedFine;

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
          `Approved write-off of ${request.quantity} ${request.item.unit} of ${
            request.item.name
          }.${
            proposedFine
              ? ` Created a ${formatRupees(proposedFine.amount)} fine for ${
                  proposedFine.student.name ?? 'student'
                }.`
              : ''
          }`,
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
        Reported by {request.requestedBy.name ?? 'a teacher'}: “{request.reason}
        ”
      </Text>
      {mode === 'approve' ? (
        <Text className="mb-3 text-sm text-gray-600">
          Approving writes off {request.quantity} {request.item.unit} from{' '}
          {request.location.name}. Stock is checked again before applying.
        </Text>
      ) : null}
      {proposedFine ? (
        mode === 'approve' ? (
          <>
            <FineConfirmSummary
              student={proposedFine.student}
              amount={proposedFine.amount}
              note={note.trim() || null}
            />
            <Text className="text-sm text-gray-600 mb-4">
              Approving creates this pending fine in the same transaction. The
              student will be notified.
            </Text>
          </>
        ) : (
          <Text className="mb-3 text-sm text-gray-600">
            Proposed fine: {proposedFine.student.name ?? 'Unnamed student'} ·{' '}
            {formatStudentSection(proposedFine.student.section)} ·{' '}
            {formatRupees(proposedFine.amount)}
          </Text>
        )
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
        label={
          mode === 'reject'
            ? 'Reject'
            : proposedFine
              ? 'Approve & create fine'
              : 'Approve'
        }
        tone={mode === 'reject' ? 'red' : undefined}
        onPress={() => void submit()}
        loading={saving}
        disabled={saving}
      />
    </BottomSheet>
  );
};
