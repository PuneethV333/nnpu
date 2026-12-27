import { useMemo, useState } from 'react';
import { FileText, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToast } from '@/hooks/useToast';
import {
  useCreatePaymentOrder,
  useGetMyInvoices,
  useVerifyPayment,
} from '@/hooks/useFees';
import { StudentInvoiceCard } from '@/components/fees/StudentInvoiceCard';
import { Banner, Button, Card, PageHeader } from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Skeleton } from '@/components/Skeleton';
import { formatMoney } from '@/lib/money';
import { errorMessage } from '@/lib/errorMessage';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  loadRazorpayCheckout,
  openRazorpayCheckout,
  RazorpayCancelledError,
} from '@/lib/razorpay';
import type { StudentInvoice } from '@/types/fees';

const startOfUtcToday = () => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
};

const FeesSkeleton = () => (
  <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2">
      {[0, 1].map((i) => (
        <Card key={i} className="text-center">
          <Skeleton className="mx-auto h-6 w-24" />
          <Skeleton className="mx-auto mt-2 h-3 w-14" />
        </Card>
      ))}
    </div>
    {[0, 1].map((i) => (
      <Card key={i}>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <div className="mt-4 space-y-2 border-t border-muted pt-3">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
          <Skeleton className="h-3 w-2/3" />
        </div>
        <Skeleton className="mt-4 h-12 w-full rounded-xl" />
      </Card>
    ))}
  </div>
);

export default function StudentFeesPage() {
  usePageTitle('Fees');
  const { showToast } = useToast();

  const invoicesQuery = useGetMyInvoices();
  const createOrder = useCreatePaymentOrder();
  const verify = useVerifyPayment();

  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [refundNotice, setRefundNotice] = useState<{
    invoiceId: string;
    amount: number;
  } | null>(null);

  const invoices = useMemo(
    () => invoicesQuery.data ?? [],
    [invoicesQuery.data],
  );

  const { totalPending, totalPaid, overdueCount } = useMemo(() => {
    const today = startOfUtcToday();
    let pending = 0;
    let paid = 0;
    let overdue = 0;

    invoices.forEach((invoice) => {
      const due = Math.max(0, invoice.totalAmount - invoice.paidAmount);
      pending += due;
      paid += invoice.paidAmount;
      if (due > 0 && invoice.dueDate < today) overdue += 1;
    });

    return {
      totalPending: pending,
      totalPaid: paid,
      overdueCount: overdue,
    };
  }, [invoices]);

  const handlePay = async (invoice: StudentInvoice) => {
    if (payingInvoiceId) return;
    setPayingInvoiceId(invoice.id);

    try {
      try {
        await loadRazorpayCheckout();
      } catch {
        showToast({
          tone: 'error',
          title: 'Online payment unavailable',
          message:
            'Could not load the payment gateway. Check your connection, or pay at the office counter.',
        });
        return;
      }

      const order = await createOrder.mutateAsync(invoice.id);

      const result = await openRazorpayCheckout({
        key: order.key,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'College Fees',
        description: invoice.description ?? 'Fee Payment',
        theme: { color: '#2563EB' },
      });

      const verification = await verify.mutateAsync({
        razorpay_order_id: result.razorpay_order_id,
        razorpay_payment_id: result.razorpay_payment_id,
        razorpay_signature: result.razorpay_signature,
      });

      // The server credits up to the invoice balance and records any excess
      // as `RefundRequired`; nothing is refunded automatically. Saying only
      // "Payment successful" would leave the student unaware money is owed
      // back to them.
      if (verification.refundRequired && verification.refundAmount) {
        setRefundNotice({
          invoiceId: invoice.id,
          amount: verification.refundAmount,
        });
        showToast({
          tone: 'info',
          title: 'Payment received',
          message: `${formatMoney(verification.refundAmount)} of this payment was more than your balance. The office will refund it.`,
          durationMs: 8000,
        });
      } else {
        setRefundNotice(null);
        showToast({
          tone: 'success',
          title: 'Payment successful',
          message: 'Your fee payment has been recorded.',
        });
      }
    } catch (err) {
      if (err instanceof RazorpayCancelledError) return;

      showToast({
        tone: 'error',
        title: 'Payment failed',
        message: friendlyErrorMessage(
          err,
          'Payment could not be completed. Please try again.',
        ),
      });
    } finally {
      setPayingInvoiceId(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Fees"
        subtitle="Invoices and online fee payments"
        right={
          invoicesQuery.isFetching && !invoicesQuery.isLoading ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <RefreshCw
                className="size-3.5 animate-spin text-accent"
                aria-hidden="true"
              />
              Updating…
            </span>
          ) : undefined
        }
      />

      {refundNotice &&
      invoices.some((inv) => inv.id === refundNotice.invoiceId) ? (
        <Banner
          tone="warning"
          title="Refund pending"
          action={
            <button
              type="button"
              onClick={() => setRefundNotice(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          }
        >
          {formatMoney(refundNotice.amount)} of your last payment exceeded the
          invoice balance. The office will refund the excess.
        </Banner>
      ) : null}

      {invoicesQuery.isLoading ? (
        <FeesSkeleton />
      ) : invoicesQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load your invoices"
            subtitle={errorMessage(
              invoicesQuery.error,
              'Check your connection and try again.',
            )}
            onRetry={() => void invoicesQuery.refetch()}
          />
        </Card>
      ) : invoices.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title="No invoices yet"
            subtitle="Fee invoices published by the college will appear here."
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Card className="text-center">
              <p
                className="text-lg font-bold tabular-nums"
                style={{
                  color: totalPending > 0 ? '#DC2626' : '#16A34A',
                }}
              >
                {formatMoney(totalPending)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Pending</p>
            </Card>
            <Card className="text-center">
              <p className="text-lg font-bold text-success tabular-nums">
                {formatMoney(totalPaid)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Paid</p>
            </Card>
          </div>

          {overdueCount > 0 ? (
            <Banner tone="danger">
              {overdueCount} invoice{overdueCount > 1 ? 's are' : ' is'} past
              the due date.
            </Banner>
          ) : null}

          <div className="space-y-4">
            {invoices.map((invoice) => (
              <StudentInvoiceCard
                key={invoice.id}
                invoice={invoice}
                onPay={(inv) => void handlePay(inv)}
                isPaying={payingInvoiceId === invoice.id}
              />
            ))}
          </div>

          <div className="flex justify-end">
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              loading={invoicesQuery.isFetching}
              onClick={() => void invoicesQuery.refetch()}
            >
              Refresh
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
