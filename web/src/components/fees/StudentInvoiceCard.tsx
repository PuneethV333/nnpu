import { AlertCircle, Calendar, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { formatDate, formatMoney } from '@/lib/money';
import type { StudentInvoice } from '@/types/fees';

/**
 * Labels for `feeBreakdown`. `tuition` is the academic fee in the admin form,
 * so the student sees the same wording the school entered. Zero amounts are
 * skipped because most invoices only bill a subset.
 */
const FEE_ROWS: {
  key: keyof StudentInvoice['feeBreakdown'];
  label: string;
}[] = [
  { key: 'tuition', label: 'Academic Fee' },
  { key: 'exam', label: 'Exam Fee' },
  { key: 'transport', label: 'Transport Fee' },
  { key: 'hostel', label: 'Hostel Fee' },
  { key: 'other', label: 'Other Fee' },
];

const INVOICE_STATUS_TONE: Record<
  StudentInvoice['status'],
  { bg: string; text: string; label: string }
> = {
  Paid: { bg: '#DCFCE7', text: '#16A34A', label: 'Paid' },
  Partial: { bg: '#FEF3C7', text: '#D97706', label: 'Partially Paid' },
  Pending: { bg: '#FEE2E2', text: '#DC2626', label: 'Pending' },
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  RAZORPAY: 'Online',
  CASH: 'Cash',
  UPI: 'UPI',
  CHEQUE: 'Cheque',
  BANK_TRANSFER: 'Bank transfer',
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  Pending: 'Pending',
  Success: 'Success',
  Failed: 'Failed',
  RefundRequired: 'Refund pending',
};

const startOfUtcToday = () => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
};

export const StudentInvoiceCard = ({
  invoice,
  onPay,
  isPaying,
}: {
  invoice: StudentInvoice;
  onPay: (invoice: StudentInvoice) => void;
  isPaying: boolean;
}) => {
  const pending = Math.max(0, invoice.totalAmount - invoice.paidAmount);
  const isOverdue =
    invoice.status !== 'Paid' && invoice.dueDate < startOfUtcToday();
  const statusTone = INVOICE_STATUS_TONE[invoice.status];
  const refundPending = invoice.payments.reduce(
    (sum, payment) =>
      payment.status === 'RefundRequired' ? sum + payment.refundAmount : sum,
    0,
  );

  return (
    <article className="rounded-2xl border border-muted bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-primary">
            {invoice.description ?? 'Fee Invoice'}
          </h2>
          <p
            className={`mt-1 inline-flex items-center gap-1 text-xs ${
              isOverdue
                ? 'font-semibold text-destructive'
                : 'text-muted-foreground'
            }`}
          >
            {isOverdue ? (
              <AlertCircle className="size-3" aria-hidden="true" />
            ) : (
              <Calendar className="size-3" aria-hidden="true" />
            )}
            {isOverdue ? 'Overdue — was due ' : 'Due '}
            {formatDate(invoice.dueDate)}
          </p>
        </div>
        <span
          className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{
            backgroundColor: statusTone.bg,
            color: statusTone.text,
          }}
        >
          {statusTone.label}
        </span>
      </div>

      <div className="mt-4 border-t border-muted pt-3">
        {FEE_ROWS.map(({ key, label }) => {
          const amount = invoice.feeBreakdown[key];
          if (amount === 0) return null;
          return (
            <div
              key={key}
              className="flex items-center justify-between py-1 text-sm"
            >
              <span className="text-muted-foreground">{label}</span>
              <span className="text-label tabular-nums">
                {formatMoney(amount)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 border-t border-muted pt-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-muted-foreground">Total</span>
          <span className="font-bold text-primary tabular-nums">
            {formatMoney(invoice.totalAmount)}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between text-sm">
          <span className="font-semibold text-muted-foreground">Paid</span>
          <span className="font-bold text-success tabular-nums">
            {formatMoney(invoice.paidAmount)}
          </span>
        </div>
        {pending > 0 ? (
          <div className="mt-1 flex items-center justify-between text-sm">
            <span className="font-semibold text-muted-foreground">Pending</span>
            <span className="font-bold text-destructive tabular-nums">
              {formatMoney(pending)}
            </span>
          </div>
        ) : null}
      </div>

      {invoice.payments.length > 0 ? (
        <div className="mt-3 border-t border-muted pt-3">
          <p className="text-[11px] font-semibold tracking-wide text-subtle">
            PAYMENT HISTORY
          </p>
          <div className="mt-2 space-y-1.5">
            {invoice.payments.map((payment) => (
              <div
                key={payment.id}
                className="flex items-center justify-between gap-3 text-xs"
              >
                <span className="min-w-0 truncate text-muted-foreground">
                  {PAYMENT_METHOD_LABEL[payment.method] ?? payment.method} ·{' '}
                  {formatMoney(payment.amount)}
                  {payment.paidAt ? ` · ${formatDate(payment.paidAt)}` : ''}
                </span>
                <span
                  className={
                    payment.status === 'Success'
                      ? 'shrink-0 font-semibold text-success'
                      : payment.status === 'RefundRequired'
                        ? 'shrink-0 font-semibold text-warning'
                        : 'shrink-0 text-muted-foreground'
                  }
                >
                  {PAYMENT_STATUS_LABEL[payment.status] ?? payment.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {refundPending > 0 ? (
        <div className="mt-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5">
          <p className="text-xs font-semibold text-[#92400E]">
            Refund pending: {formatMoney(refundPending)}
          </p>
          <p className="mt-0.5 text-xs leading-4 text-[#B45309]">
            This payment was more than your balance. The office will refund the
            excess.
          </p>
        </div>
      ) : null}

      {pending > 0 ? (
        <Button
          className="mt-4 w-full"
          size="lg"
          icon={CreditCard}
          loading={isPaying}
          onClick={() => onPay(invoice)}
        >
          {isPaying ? 'Opening checkout…' : `Pay ${formatMoney(pending)}`}
        </Button>
      ) : null}
    </article>
  );
};
