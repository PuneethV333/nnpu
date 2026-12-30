import React, { useState } from 'react';
import { Text, View } from 'react-native';
import {
  Banner,
  BottomSheet,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  FineConfirmSummary,
  FineStudentSelector,
  type FineDraft,
} from '@/components/inventory/FineStudentSelector';
import { useAddInventoryFine } from '@/src/hooks/useInventory';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { parsePositiveInt } from '@/src/libs/inventory';
import { formatRupees } from '@/src/libs/library';
import type {
  InventoryStudentSearchResult,
  InventoryWriteOffRequest,
} from '@/src/types/inventory';

export const AddInventoryFineSheet = ({
  request,
  onClose,
  onSuccess,
}: {
  request: InventoryWriteOffRequest;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  const [draft, setDraft] = useState<FineDraft>({
    student: null,
    amount: '',
  });
  const [pendingFine, setPendingFine] = useState<{
    student: InventoryStudentSearchResult;
    amount: number;
  } | null>(null);
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [error, setError] = useState<string | null>(null);
  const addFine = useAddInventoryFine();

  const review = () => {
    setError(null);
    if (!draft.student) {
      setError('Select an active student to fine.');
      return;
    }
    const parsed = parsePositiveInt(draft.amount);
    if (parsed === null) {
      setError('Fine amount must be a positive whole number of rupees.');
      return;
    }
    setPendingFine({ student: draft.student, amount: parsed });
    setStep('confirm');
  };

  const submit = async () => {
    if (!pendingFine) return;
    setError(null);
    try {
      await addFine.mutateAsync({
        id: request.id,
        body: {
          studentId: pendingFine.student.userId,
          amount: pendingFine.amount,
        },
      });
      onSuccess(
        `Fined ${pendingFine.student.name ?? 'student'} ${formatRupees(
          pendingFine.amount,
        )} for this write-off.`,
      );
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
      setStep('form');
    }
  };

  return (
    <BottomSheet
      title={step === 'confirm' ? 'Confirm student fine' : 'Fine a student'}
      subtitle={`${request.location.name} · ${request.quantity} ${request.item.unit} of ${request.item.name}`}
      onClose={() => {
        if (!addFine.isPending) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't add this fine">
            {error}
          </Banner>
        </View>
      ) : null}

      {step === 'confirm' && pendingFine ? (
        <>
          <FineConfirmSummary
            student={pendingFine.student}
            amount={pendingFine.amount}
          />
          <Text className="text-sm text-gray-600 mb-4">
            The fine will be pending until an admin or accountant records cash
            payment or waives it. The student will be notified.
          </Text>
          <View className="flex-row" style={{ gap: 8 }}>
            <View className="flex-1">
              <PrimaryButton
                label="Back"
                tone="neutral"
                onPress={() => setStep('form')}
                disabled={addFine.isPending}
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label="Create fine"
                onPress={() => void submit()}
                loading={addFine.isPending}
                disabled={addFine.isPending}
              />
            </View>
          </View>
        </>
      ) : (
        <>
          <Text className="text-sm text-gray-600 mb-3">
            This approved write-off has no active fine. Add one fine for an
            active student in whole rupees.
          </Text>
          <FineStudentSelector
            draft={draft}
            onChange={setDraft}
            disabled={addFine.isPending}
          />
          <PrimaryButton
            label="Review fine"
            onPress={review}
            disabled={addFine.isPending}
          />
        </>
      )}
    </BottomSheet>
  );
};
