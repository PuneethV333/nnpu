import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import {
  Banner,
  BottomSheet,
  Field,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  FineConfirmSummary,
  FineStudentSelector,
  type FineDraft,
} from '@/components/inventory/FineStudentSelector';
import { useCreateWriteOffRequest } from '@/src/hooks/useInventory';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { newRequestId, parsePositiveInt } from '@/src/libs/inventory';
import { formatRupees } from '@/src/libs/library';
import type {
  InventoryInChargeRoom,
  InventoryInChargeRoomItem,
  InventoryStudentSearchResult,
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
    <BottomSheet
      title={
        confirming ? 'Confirm proposed fine' : 'Report broken or lost item'
      }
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

      {confirming && pendingFine ? (
        <>
          <FineConfirmSummary
            student={pendingFine.student}
            amount={pendingFine.amount}
          />
          <Text className="text-sm text-gray-600 mb-4">
            Submitting reports {quantity} {item.unit} of {item.name} from{' '}
            {room.name}. The fine is created only if an admin or accountant
            approves this report; the student will be notified then.
          </Text>
          <View className="flex-row" style={{ gap: 8 }}>
            <View className="flex-1">
              <PrimaryButton
                label="Back"
                tone="neutral"
                onPress={() => setStep('form')}
                disabled={createRequest.isPending}
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label="Submit with fine"
                onPress={() => void submit()}
                loading={createRequest.isPending}
                disabled={createRequest.isPending}
              />
            </View>
          </View>
        </>
      ) : (
        <>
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
          <View className="rounded-2xl border border-gray-100 bg-gray-50 p-3 mb-4">
            <View
              className="flex-row items-start justify-between"
              style={{ gap: 12 }}
            >
              <View className="flex-1">
                <Text className="text-sm font-semibold text-gray-900">
                  Propose a student fine
                </Text>
                <Text className="text-xs text-gray-500 mt-0.5">
                  Optional. The admin sees this fine when reviewing the report
                  and it is created only if they approve.
                </Text>
              </View>
              <Switch
                value={fineEnabled}
                onValueChange={(next) => {
                  setFineEnabled(next);
                  setStep('form');
                  setPendingFine(null);
                  setError(null);
                }}
                disabled={createRequest.isPending}
                trackColor={{ false: '#D1D5DB', true: '#93C5FD' }}
                thumbColor={fineEnabled ? '#2563EB' : '#FFFFFF'}
              />
            </View>
            {fineEnabled ? (
              <View className="mt-3">
                <FineStudentSelector
                  draft={fineDraft}
                  onChange={setFineDraft}
                  disabled={createRequest.isPending}
                />
              </View>
            ) : null}
          </View>
          <PrimaryButton
            label={fineEnabled ? 'Review fine' : 'Submit request'}
            onPress={primaryAction}
            loading={createRequest.isPending}
            disabled={createRequest.isPending}
          />
        </>
      )}
    </BottomSheet>
  );
};
