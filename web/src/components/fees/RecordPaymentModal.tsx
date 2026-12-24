import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useRecordManualPayment } from '@/hooks/useFees';
import { errorMessage } from '@/lib/errorMessage';
import { formatMoney, paiseToRupees, rupeesToPaise } from '@/lib/money';
import { Banner, Button, FieldLabel, Input } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

const METHODS = [
  { key: 'CASH', label: 'Cash', referenceLabel: 'Receipt no. (optional)' },
  { key: 'UPI', label: 'UPI', referenceLabel: 'UPI reference (optional)' },
  { key: 'CHEQUE', label: 'Cheque', referenceLabel: 'Cheque no. (optional)' },
  {
    key: 'BANK_TRANSFER',
    label: 'Bank transfer',
    referenceLabel: 'Transfer reference (optional)',
  },
] as const;

type Method = (typeof METHODS)[number]['key'];

export const RecordPaymentModal = ({
  invoice,
  onClose,
}: {
  invoice: {
    id: string;
    description: string | null;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
  };
  onClose: () => void;
}) => {
  const [method, setMethod] = useState<Method>('CASH');
  const [amountText, setAmountText] = useState(() =>
    String(paiseToRupees(invoice.balanceAmount)),
  );
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const record = useRecordManualPayment();

  const selected = METHODS.find((m) => m.key === method) ?? METHODS[0];
  const amount = useMemo(() => rupeesToPaise(amountText), [amountText]);

  const tooMuch = amount !== null && amount > invoice.balanceAmount;
  const invalid = amount === null || amount <= 0 || tooMuch;

  const submit = () => {
    if (amount === null || invalid || record.isPending) return;
    setError(null);

    record.mutate(
      {
        invoiceId: invoice.id,
        method,
        amount,
        reference: reference.trim() || undefined,
      },
      {
        onSuccess: (res) => {
          const tail =
            res.balanceAmount > 0
              ? ` ${formatMoney(res.balanceAmount)} still due.`
              : ' This invoice is now fully paid.';
          setSuccess(
            `${formatMoney(res.amount)} received by ${selected.label.toLowerCase()}.${tail}`,
          );
        },
        onError: (err) =>
          setError(errorMessage(err, 'Could not record payment')),
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a payment"
      subtitle={`${invoice.description ?? 'Fee Invoice'} · ${formatMoney(invoice.balanceAmount)} due`}
      size="md"
    >
      {success ? (
        <div className="space-y-4">
          <Banner tone="success" title="Payment recorded">
            {success}
          </Banner>
          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <FieldLabel>Paid by</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {METHODS.map((m) => {
                const active = m.key === method;
                return (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMethod(m.key)}
                    className={
                      active
                        ? 'rounded-full border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white'
                        : 'rounded-full border border-border bg-card px-3 py-1.5 text-sm font-medium text-label hover:bg-muted'
                    }
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="payment-amount">
              Amount received (₹)
            </FieldLabel>
            <Input
              id="payment-amount"
              value={amountText}
              onChange={(e) => {
                setAmountText(e.target.value);
                if (error) setError(null);
              }}
              placeholder="0"
              inputMode="decimal"
              autoComplete="off"
            />
            {tooMuch ? (
              <p className="mt-1.5 text-xs text-destructive">
                More than the {formatMoney(invoice.balanceAmount)} owed on this
                invoice.
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-muted-foreground">
                {amount !== null && amount > 0
                  ? `Balance after this: ${formatMoney(invoice.balanceAmount - amount)}`
                  : 'Enter the amount received.'}
              </p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="payment-reference">
              {selected.referenceLabel}
            </FieldLabel>
            <Input
              id="payment-reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Optional"
              autoCapitalize="characters"
            />
          </div>

          {error ? <Banner tone="danger" title={error} /> : null}

          <div className="flex gap-3">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={onClose}
              disabled={record.isPending}
            >
              Cancel
            </Button>
            <Button
              className="flex-[2]"
              icon={Check}
              loading={record.isPending}
              disabled={invalid}
              onClick={submit}
            >
              {amount !== null && amount > 0
                ? `Record ${formatMoney(amount)}`
                : 'Record payment'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
