import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  DollarSign,
  FileText,
  User,
  UserX,
  Users,
  XCircle,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAdminDashboard } from '@/hooks/useDashboard';
import { useGetAllSections } from '@/hooks/useSections';
import { useGetStudents } from '@/hooks/useStudents';
import {
  useGetStudentInvoices,
  useResolveRefund,
  useVoidPendingPayment,
} from '@/hooks/useFees';
import { errorMessage } from '@/lib/errorMessage';
import { formatDate, formatMoney } from '@/lib/money';
import type { StudentInvoice } from '@/types/fees';
import { SectionPicker } from '@/components/ui/SectionPicker';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  StatCard,
} from '@/components/ui/Primitives';
import {
  EmptyState,
  ErrorState,
  SkeletonRows,
} from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';
import { GenerateInvoicesModal } from '@/components/fees/GenerateInvoicesModal';
import { RecordPaymentModal } from '@/components/fees/RecordPaymentModal';
import { cn } from '@/lib/cn';

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  RAZORPAY: 'Online',
  CASH: 'Cash',
  UPI: 'UPI',
  CHEQUE: 'Cheque',
  BANK_TRANSFER: 'Bank transfer',
};

const PAYMENT_STATUS_TONE: Record<
  string,
  { bg: string; text: string; label: string }
> = {
  Pending: { bg: '#FEF3C7', text: '#B45309', label: 'Pending' },
  Success: { bg: '#DCFCE7', text: '#16A34A', label: 'Success' },
  Failed: { bg: '#F3F4F6', text: '#6B7280', label: 'Failed' },
  RefundRequired: { bg: '#FEE2E2', text: '#DC2626', label: 'Refund required' },
};

const INVOICE_STATUS_TONE: Record<
  StudentInvoice['status'],
  { bg: string; text: string; label: string }
> = {
  Paid: { bg: '#DCFCE7', text: '#16A34A', label: 'Paid' },
  Partial: { bg: '#FEF3C7', text: '#D97706', label: 'Partially Paid' },
  Pending: { bg: '#FEE2E2', text: '#DC2626', label: 'Pending' },
};

type InvoiceForPayment = {
  id: string;
  description: string | null;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
};

type ConfirmTarget =
  | { kind: 'void'; invoice: StudentInvoice }
  | { kind: 'refund'; invoice: StudentInvoice; paymentId: string; refundAmount: number };

const InvoiceRow = ({
  invoice,
  onRecord,
  onVoidPending,
  onResolveRefund,
  voidingPending,
  resolvingPaymentId,
}: {
  invoice: StudentInvoice;
  onRecord: () => void;
  onVoidPending: () => void;
  onResolveRefund: (paymentId: string) => void;
  voidingPending: boolean;
  resolvingPaymentId: string | null;
}) => {
  const tone = INVOICE_STATUS_TONE[invoice.status];

  return (
    <div className="border-b border-muted px-4 py-4 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-primary">
          {invoice.description ?? 'Fee Invoice'}
        </p>
        <span
          className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{ backgroundColor: tone.bg, color: tone.text }}
        >
          {tone.label.toUpperCase()}
        </span>
      </div>

      <p className="mt-1 text-xs text-subtle">
        Due {formatDate(invoice.dueDate)}
      </p>

      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Paid {formatMoney(invoice.paidAmount)} of{' '}
          {formatMoney(invoice.totalAmount)}
        </p>
        <p
          className="text-sm font-bold tabular-nums"
          style={{ color: invoice.balanceAmount > 0 ? '#DC2626' : '#16A34A' }}
        >
          {formatMoney(invoice.balanceAmount)}
        </p>
      </div>

      {invoice.payments.length > 0 ? (
        <div className="mt-3 space-y-2.5 border-t border-muted pt-3">
          <p className="text-[11px] font-semibold tracking-wide text-subtle">
            PAYMENTS
          </p>
          {invoice.payments.map((payment) => {
            const payTone = PAYMENT_STATUS_TONE[payment.status] ?? {
              bg: '#F3F4F6',
              text: '#6B7280',
              label: payment.status,
            };
            const resolving = resolvingPaymentId === payment.id;
            return (
              <div key={payment.id}>
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {PAYMENT_METHOD_LABEL[payment.method] ?? payment.method} ·{' '}
                    {formatMoney(payment.amount)}
                    {payment.reference ? ` · ${payment.reference}` : ''}
                  </p>
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: payTone.bg,
                      color: payTone.text,
                    }}
                  >
                    {payTone.label.toUpperCase()}
                  </span>
                </div>

                {payment.status === 'Pending' ? (
                  <button
                    type="button"
                    onClick={onVoidPending}
                    disabled={voidingPending}
                    className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-2 text-xs font-semibold text-[#B45309] transition hover:bg-[#FEF3C7] disabled:opacity-50"
                  >
                    <XCircle className="size-3.5" aria-hidden="true" />
                    {voidingPending ? 'Voiding…' : 'Void pending payment'}
                  </button>
                ) : null}

                {payment.status === 'RefundRequired' ? (
                  <div className="mt-2 rounded-xl border border-destructive-border bg-destructive-soft p-2.5">
                    <p className="text-xs leading-4 font-medium text-destructive-strong">
                      Refund {formatMoney(payment.refundAmount)} to the student,
                      then mark it resolved.
                    </p>
                    <button
                      type="button"
                      onClick={() => onResolveRefund(payment.id)}
                      disabled={resolving}
                      className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#FCA5A5] bg-white px-2.5 py-2 text-xs font-semibold text-destructive-strong transition hover:bg-destructive-soft disabled:opacity-50"
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      {resolving ? 'Resolving…' : 'Mark refund resolved'}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {invoice.balanceAmount > 0 ? (
        <button
          type="button"
          onClick={onRecord}
          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#BFDBFE] bg-card px-2.5 py-2 text-[13px] font-semibold text-accent transition hover:bg-accent-soft"
        >
          <DollarSign className="size-3.5" aria-hidden="true" />
          Record a payment
        </button>
      ) : null}
    </div>
  );
};

export default function FeesPage() {
  usePageTitle('Fees');

  const {
    data: sections,
    isLoading: sectionsLoading,
    isError: sectionsError,
    refetch: refetchSections,
  } = useGetAllSections('current');
  const { data: dashboard } = useAdminDashboard();

  const [sectionId, setSectionId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [recording, setRecording] = useState<InvoiceForPayment | null>(null);
  const [confirm, setConfirm] = useState<ConfirmTarget | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'danger';
    title: string;
    message: string;
  } | null>(null);

  const { data: students, isLoading: studentsLoading } =
    useGetStudents(sectionId);
  const { data: invoices, isLoading: invoicesLoading } =
    useGetStudentInvoices(studentId);
  const voidPending = useVoidPendingPayment();
  const resolveRefund = useResolveRefund();

  const selectedStudent = useMemo(
    () => students?.find((s) => s.id === studentId) ?? null,
    [students, studentId],
  );

  const section = useMemo(
    () => sections?.find((s) => s.id === sectionId) ?? null,
    [sections, sectionId],
  );

  const onSelectSection = (id: string) => {
    setSectionId(id);
    setStudentId('');
    setNotice(null);
  };

  const confirmVoidPending = () => {
    if (!confirm || confirm.kind !== 'void') return;
    voidPending.mutate(
      { invoiceId: confirm.invoice.id },
      {
        onSuccess: () => {
          setConfirm(null);
          setNotice({
            tone: 'success',
            title: 'Pending payment voided',
            message: 'A new payment can now be started for this invoice.',
          });
        },
        onError: (err) =>
          setNotice({
            tone: 'danger',
            title: 'Could not void payment',
            message: errorMessage(err),
          }),
      },
    );
  };

  const confirmResolveRefund = () => {
    if (!confirm || confirm.kind !== 'refund') return;
    resolveRefund.mutate(
      { paymentId: confirm.paymentId },
      {
        onSuccess: () => {
          setConfirm(null);
          setNotice({
            tone: 'success',
            title: 'Refund resolved',
            message: 'The payment is now marked Success.',
          });
        },
        onError: (err) =>
          setNotice({
            tone: 'danger',
            title: 'Could not resolve refund',
            message: errorMessage(err),
          }),
      },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Fees" />

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard
          label="Pending Invoices"
          value={dashboard?.fees.pendingInvoices ?? 0}
        />
        <StatCard label="Sections" value={sections?.length ?? 0} />
      </div>

      <Card>
        <p className="text-xs font-semibold tracking-wide text-muted-foreground">
          TOTAL OUTSTANDING
        </p>
        <p className="mt-1 text-3xl font-extrabold text-primary tabular-nums">
          {formatMoney(dashboard?.fees.amountPending ?? 0)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Across all unpaid invoices in the college
        </p>
      </Card>

      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-primary">
            Student Invoices
          </h2>
          <Button
            variant="secondary"
            icon={FileText}
            disabled={!sectionId || (students?.length ?? 0) === 0}
            onClick={() => setGenerating(true)}
            className="sm:w-auto"
          >
            Generate invoices
          </Button>
        </div>

        {notice ? (
          <Banner
            tone={notice.tone}
            title={notice.title}
            action={
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-xs font-semibold underline"
              >
                Dismiss
              </button>
            }
          >
            {notice.message}
          </Banner>
        ) : null}

        {sectionsLoading ? (
          <SkeletonRows count={4} />
        ) : sectionsError ? (
          <ErrorState
            title="Couldn't load sections"
            subtitle="Check your connection and try again."
            onRetry={() => void refetchSections()}
          />
        ) : !sections || sections.length === 0 ? (
          <Card>
            <EmptyState
              title="No sections yet"
              subtitle="Sections appear once the college creates them."
            />
          </Card>
        ) : (
          <>
            <SectionPicker
              sections={sections}
              selectedId={sectionId}
              onSelect={onSelectSection}
            />

            {!sectionId ? (
              <Card>
                <EmptyState
                  icon={Users}
                  title="Pick a section"
                  subtitle="Choose a section to see its students."
                />
              </Card>
            ) : studentsLoading ? (
              <SkeletonRows count={3} />
            ) : !students || students.length === 0 ? (
              <Card>
                <EmptyState
                  icon={UserX}
                  title="No students in this section"
                  subtitle="Nobody has been enrolled here yet."
                />
              </Card>
            ) : (
              <>
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="Students"
                >
                  {students.map((s) => {
                    const selected = studentId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setStudentId(s.id);
                          setNotice(null);
                        }}
                        className={cn(
                          'rounded-full border px-3 py-2 text-sm font-medium transition',
                          selected
                            ? 'border-accent bg-accent text-white'
                            : 'border-border bg-card text-label hover:bg-muted',
                        )}
                      >
                        {s.name ?? s.id}
                      </button>
                    );
                  })}
                </div>

                <div className="overflow-hidden rounded-2xl border border-muted bg-card">
                  {!studentId ? (
                    <EmptyState
                      icon={User}
                      title="Pick a student to see their invoices."
                    />
                  ) : invoicesLoading ? (
                    <SkeletonRows count={3} className="border-0" />
                  ) : !invoices || invoices.length === 0 ? (
                    <EmptyState
                      icon={FileText}
                      title={`${selectedStudent?.name ?? 'This student'} has no invoices yet.`}
                    />
                  ) : (
                    invoices.map((inv) => (
                      <InvoiceRow
                        key={inv.id}
                        invoice={inv}
                        onRecord={() => setRecording(inv)}
                        onVoidPending={() =>
                          setConfirm({ kind: 'void', invoice: inv })
                        }
                        onResolveRefund={(paymentId) => {
                          const payment = inv.payments.find(
                            (p) => p.id === paymentId,
                          );
                          if (!payment) return;
                          setConfirm({
                            kind: 'refund',
                            invoice: inv,
                            paymentId,
                            refundAmount: payment.refundAmount,
                          });
                        }}
                        voidingPending={
                          voidPending.isPending &&
                          voidPending.variables?.invoiceId === inv.id
                        }
                        resolvingPaymentId={
                          resolveRefund.isPending
                            ? (resolveRefund.variables?.paymentId ?? null)
                            : null
                        }
                      />
                    ))
                  )}
                </div>
              </>
            )}
          </>
        )}
      </section>

      {generating && section ? (
        <GenerateInvoicesModal
          sectionId={section.id}
          sectionName={section.name}
          academicYearId={section.academicYearId}
          academicYearLabel={section.academicYearLabel}
          studentCount={students?.length ?? 0}
          onClose={() => setGenerating(false)}
        />
      ) : null}

      {recording ? (
        <RecordPaymentModal
          invoice={recording}
          onClose={() => setRecording(null)}
        />
      ) : null}

      <ConfirmDialog
        open={!!confirm}
        title={
          confirm?.kind === 'void'
            ? 'Void pending payment?'
            : 'Mark refund resolved?'
        }
        message={
          confirm?.kind === 'void'
            ? `The open pending payment on "${confirm.invoice.description ?? 'Fee Invoice'}" will be marked Failed so the student can start a fresh payment.`
            : confirm?.kind === 'refund'
              ? `Only do this after issuing the ${formatMoney(confirm.refundAmount)} refund to the student. The payment will be marked Success and the refund cleared.`
              : undefined
        }
        confirmLabel={
          confirm?.kind === 'void' ? 'Void pending' : 'Mark resolved'
        }
        danger={confirm?.kind === 'void'}
        loading={voidPending.isPending || resolveRefund.isPending}
        onConfirm={
          confirm?.kind === 'void' ? confirmVoidPending : confirmResolveRefund
        }
        onClose={() => {
          if (!voidPending.isPending && !resolveRefund.isPending) {
            setConfirm(null);
          }
        }}
      />
    </div>
  );
}
