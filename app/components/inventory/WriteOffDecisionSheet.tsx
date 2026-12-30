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
import {
  useApproveWriteOffRequest,
  useRejectWriteOffRequest,
} from '@/src/hooks/useInventory';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { parsePositiveInt } from '@/src/libs/inventory';
import { formatRupees } from '@/src/libs/library';
import type {
  ApproveWriteOffRequestBody,
  InventoryStudentSearchResult,
  InventoryWriteOffRequest,
} from '@/src/types/inventory';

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
        const body: ApproveWriteOffRequestBody = {
          ...(trimmed ? { note: trimmed } : {}),
          ...(pendingFine
            ? {
                fine: {
                  studentId: pendingFine.student.userId,
                  amount: pendingFine.amount,
                },
              }
            : {}),
        };
        await approve.mutateAsync({ id: request.id, body });
        onSuccess(
          `Approved write-off of ${request.quantity} ${request.item.unit} of ${
            request.item.name
          }.${
            pendingFine
              ? ` Fined ${pendingFine.student.name ?? 'student'} ${formatRupees(
                  pendingFine.amount,
                )}.`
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

  const primaryAction = () => {
    setError(null);
    if (mode === 'reject') {
      void submit();
      return;
    }
    if (!fineEnabled) {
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

  const confirming = mode === 'approve' && step === 'confirm' && !!pendingFine;

  return (
    <BottomSheet
      title={
        confirming
          ? 'Confirm student fine'
          : mode === 'approve'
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

      {confirming && pendingFine ? (
        <>
          <FineConfirmSummary
            student={pendingFine.student}
            amount={pendingFine.amount}
            note={note.trim() || null}
          />
          <Text className="text-sm text-gray-600 mb-4">
            Approving writes off {request.quantity} {request.item.unit} from{' '}
            {request.location.name} and creates this pending fine in the same
            transaction. The student will be notified.
          </Text>
          <View className="flex-row" style={{ gap: 8 }}>
            <View className="flex-1">
              <PrimaryButton
                label="Back"
                tone="neutral"
                onPress={() => setStep('form')}
                disabled={saving}
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label="Approve & fine student"
                onPress={() => void submit()}
                loading={saving}
                disabled={saving}
              />
            </View>
          </View>
        </>
      ) : (
        <>
          <Text className="mb-3 text-sm text-gray-600">
            Reported by {request.requestedBy.name ?? 'a teacher'}: “
            {request.reason}”
          </Text>
          {mode === 'approve' ? (
            <Text className="mb-3 text-sm text-gray-600">
              Approving writes off {request.quantity} {request.item.unit} from{' '}
              {request.location.name}. Stock is checked again before applying.
            </Text>
          ) : null}
          <Field
            label={
              mode === 'reject' ? 'Reason for rejection' : 'Note (optional)'
            }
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
          {mode === 'approve' ? (
            <View className="rounded-2xl border border-gray-100 bg-gray-50 p-3 mb-4">
              <View
                className="flex-row items-start justify-between"
                style={{ gap: 12 }}
              >
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-gray-900">
                    Fine a student
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    Off by default. Add one fine for an active student when
                    approving this report.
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
                  disabled={saving}
                  trackColor={{ false: '#D1D5DB', true: '#93C5FD' }}
                  thumbColor={fineEnabled ? '#2563EB' : '#FFFFFF'}
                />
              </View>
              {fineEnabled ? (
                <View className="mt-3">
                  <FineStudentSelector
                    draft={fineDraft}
                    onChange={setFineDraft}
                    disabled={saving}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
          <PrimaryButton
            label={
              mode === 'approve'
                ? fineEnabled
                  ? 'Review fine'
                  : 'Approve'
                : 'Reject'
            }
            tone={mode === 'reject' ? 'red' : undefined}
            onPress={primaryAction}
            loading={saving}
            disabled={saving}
          />
        </>
      )}
    </BottomSheet>
  );
};
