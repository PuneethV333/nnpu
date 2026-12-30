import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Banner, Button } from '@/components/ui/Primitives';
import {
  FineConfirmSummary,
  FineStudentSelector,
  type FineDraft,
} from '@/components/inventory/FineStudentSelector';
import { useAddInventoryFine } from '@/hooks/useInventory';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { parsePositiveInt } from '@/lib/inventory';
import { formatRupees } from '@/lib/library';
import type { InventoryWriteOffRequest } from '@/types/inventory';

export const AddInventoryFineModal = ({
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
  const [amount, setAmount] = useState<number | null>(null);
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
    setAmount(parsed);
    setStep('confirm');
  };

  const submit = async () => {
    if (!draft.student || amount === null) return;
    setError(null);
    try {
      await addFine.mutateAsync({
        id: request.id,
        body: { studentId: draft.student.userId, amount },
      });
      onSuccess(
        `Fined ${draft.student.name ?? 'student'} ${formatRupees(amount)} for this write-off.`,
      );
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
      setStep('form');
    }
  };

  return (
    <Modal
      open
      onClose={() => !addFine.isPending && onClose()}
      title="Fine a student"
      subtitle={`${request.location.name} · ${request.quantity} ${request.item.unit} of ${request.item.name}`}
      footer={
        <div className="flex justify-end gap-2">
          {step === 'confirm' ? (
            <Button
              variant="secondary"
              onClick={() => setStep('form')}
              disabled={addFine.isPending}
            >
              Back
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={onClose}
              disabled={addFine.isPending}
            >
              Cancel
            </Button>
          )}
          {step === 'confirm' ? (
            <Button loading={addFine.isPending} onClick={() => void submit()}>
              Create fine
            </Button>
          ) : (
            <Button onClick={review}>Review fine</Button>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't add this fine">
            {error}
          </Banner>
        ) : null}
        {step === 'confirm' && draft.student && amount !== null ? (
          <>
            <FineConfirmSummary student={draft.student} amount={amount} />
            <p className="text-sm text-muted-foreground">
              The fine will be pending until an admin or accountant records
              cash payment or waives it. The student will be notified.
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              This approved write-off has no active fine. Add one fine for an
              active student in whole rupees.
            </p>
            <FineStudentSelector
              draft={draft}
              onChange={setDraft}
              disabled={addFine.isPending}
              idPrefix="add-inventory-fine"
            />
          </>
        )}
      </div>
    </Modal>
  );
};
