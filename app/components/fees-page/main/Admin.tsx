import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useGetAllSections } from '@/src/hooks/useSections';
import { useGetStudents } from '@/src/hooks/useStudents';
import {
  useGetStudentInvoices,
  useResolveRefund,
  useVoidPendingPayment,
} from '@/src/hooks/useFees';
import type { StudentInvoice } from '@/src/types/fees';
import { errorMessage } from '@/src/libs/errorMessage';
import {
  GenerateInvoicesButton,
  GenerateInvoicesSheet,
} from '@/components/fees-page/GenerateInvoicesSheet';
import { useGetAdminDashboard } from '@/src/hooks/useDashboard';
import RecordCashPaymentSheet from '@/components/fees-page/RecordCashPaymentSheet';
import { formatDate, formatMoney } from '@/src/libs/money';
import { SectionPicker } from '@/components/attendance-page/SectionPicker';
import { StatCard } from '@/components/profile-page/StatCard';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import {
  SkeletonStatRow,
  SkeletonList,
  ChipRowSkeleton,
  MetricCardSkeleton,
} from '@/components/ui/skeletons';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { colors } from '@/constants/theme';

/** The subset the record-payment sheet needs from an invoice row. */
type InvoiceForPayment = {
  id: string;
  description: string | null;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
};

type InvoicePayment = StudentInvoice['payments'][number];

const PAYMENT_METHOD_LABEL: Record<InvoicePayment['method'], string> = {
  RAZORPAY: 'Online',
  CASH: 'Cash',
  UPI: 'UPI',
  CHEQUE: 'Cheque',
  BANK_TRANSFER: 'Bank transfer',
};

const PAYMENT_STATUS_TONE: Record<
  InvoicePayment['status'],
  { bg: string; text: string; label: string }
> = {
  Pending: { bg: '#FEF3C7', text: '#B45309', label: 'Pending' },
  Success: { bg: '#DCFCE7', text: '#16A34A', label: 'Success' },
  Failed: { bg: '#F3F4F6', text: '#6B7280', label: 'Failed' },
  RefundRequired: { bg: '#FEE2E2', text: '#DC2626', label: 'Refund required' },
};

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
  const tone =
    invoice.status === 'Paid'
      ? { bg: '#DCFCE7', text: '#16A34A' }
      : invoice.status === 'Partial'
        ? { bg: '#FEF3C7', text: '#D97706' }
        : { bg: '#FEE2E2', text: '#DC2626' };

  return (
    <View className="px-4 py-3 border-b border-gray-100 last:border-b-0">
      <View className="flex-row items-center justify-between">
        <Text className="text-[15px] font-semibold text-gray-900 flex-1 mr-2" numberOfLines={1}>
          {invoice.description ?? 'Fee Invoice'}
        </Text>
        <View style={{ backgroundColor: tone.bg }} className="rounded-full px-2.5 py-1">
          <Text style={{ color: tone.text }} className="text-[11px] font-bold">
            {invoice.status.toUpperCase()}
          </Text>
        </View>
      </View>

      <Text className="text-xs text-gray-400 mt-1">
        Due {formatDate(invoice.dueDate)}
      </Text>

      <View className="flex-row items-center justify-between mt-2">
        <Text className="text-sm text-gray-500">
          Paid {formatMoney(invoice.paidAmount)} of {formatMoney(invoice.totalAmount)}
        </Text>
        <Text
          className="text-sm font-bold"
          style={{ color: invoice.balanceAmount > 0 ? '#DC2626' : '#16A34A' }}
        >
          {formatMoney(invoice.balanceAmount)}
        </Text>
      </View>

      {invoice.payments.length > 0 ? (
        <View className="mt-3 pt-3 border-t border-gray-100" style={{ gap: 10 }}>
          <Text className="text-[11px] font-semibold text-gray-400 tracking-wide">
            PAYMENTS
          </Text>
          {invoice.payments.map((payment) => {
            const payTone = PAYMENT_STATUS_TONE[payment.status];
            const resolving = resolvingPaymentId === payment.id;
            return (
              <View key={payment.id}>
                <View className="flex-row items-center justify-between">
                  <Text
                    className="text-xs text-gray-600 flex-1 mr-2"
                    numberOfLines={1}
                  >
                    {PAYMENT_METHOD_LABEL[payment.method]} · {formatMoney(payment.amount)}
                    {payment.reference ? ` · ${payment.reference}` : ''}
                  </Text>
                  <View
                    className="rounded-full px-2 py-0.5"
                    style={{ backgroundColor: payTone.bg }}
                  >
                    <Text
                      className="text-[10px] font-bold"
                      style={{ color: payTone.text }}
                    >
                      {payTone.label.toUpperCase()}
                    </Text>
                  </View>
                </View>

                {payment.status === 'Pending' ? (
                  <Pressable
                    onPress={onVoidPending}
                    disabled={voidingPending}
                    accessibilityRole="button"
                    accessibilityLabel="Void pending payment"
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#FDE68A',
                      backgroundColor: pressed ? '#FEF3C7' : '#FFFBEB',
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      gap: 6,
                      opacity: voidingPending ? 0.5 : 1,
                    })}
                  >
                    {voidingPending ? (
                      <ActivityIndicator size="small" color="#B45309" />
                    ) : (
                      <Feather name="x-circle" size={14} color="#B45309" />
                    )}
                    <Text className="text-xs font-semibold" style={{ color: '#B45309' }}>
                      {voidingPending ? 'Voiding…' : 'Void pending payment'}
                    </Text>
                  </Pressable>
                ) : null}

                {payment.status === 'RefundRequired' ? (
                  <View
                    className="mt-2 rounded-xl border p-2.5"
                    style={{ borderColor: '#FECACA', backgroundColor: '#FEF2F2' }}
                  >
                    <Text
                      className="text-xs font-medium leading-4"
                      style={{ color: '#B91C1C' }}
                    >
                      Refund {formatMoney(payment.refundAmount)} to the student, then mark
                      it resolved.
                    </Text>
                    <Pressable
                      onPress={() => onResolveRefund(payment.id)}
                      disabled={resolving}
                      accessibilityRole="button"
                      accessibilityLabel="Mark refund resolved"
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginTop: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#FCA5A5',
                        backgroundColor: pressed ? '#FEE2E2' : '#FFFFFF',
                        paddingVertical: 8,
                        paddingHorizontal: 10,
                        gap: 6,
                        opacity: resolving ? 0.5 : 1,
                      })}
                    >
                      {resolving ? (
                        <ActivityIndicator size="small" color="#B91C1C" />
                      ) : (
                        <Feather name="check-circle" size={14} color="#B91C1C" />
                      )}
                      <Text className="text-xs font-semibold" style={{ color: '#B91C1C' }}>
                        {resolving ? 'Resolving…' : 'Mark refund resolved'}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Cash, UPI, cheque and bank transfers all arrive at the office, not
          through checkout — this is the only way those show up as paid. */}
      {invoice.balanceAmount > 0 ? (
        <Pressable
          onPress={onRecord}
          accessibilityRole="button"
          className="flex-row items-center justify-center mt-3 rounded-xl border"
          style={({ pressed }) => ({
            backgroundColor: pressed ? '#EFF6FF' : '#FFFFFF',
            borderColor: '#BFDBFE',
            paddingVertical: 8,
            gap: 6,
          })}
        >
          <Feather name="dollar-sign" size={14} color={colors.accent} />
          <Text className="text-[13px] font-semibold" style={{ color: colors.accent }}>
            Record a payment
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const FeesPage = () => {
  const tabBarClearance = useTabBarClearance();
  const {
    data: sections,
    isLoading: sectionsLoading,
    isError: sectionsError,
    refetch: refetchSections,
  } = useGetAllSections('current');
  const { data: dashboard } = useGetAdminDashboard();

  const [sectionId, setSectionId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [recording, setRecording] = useState<InvoiceForPayment | null>(null);

  const { data: students, isLoading: studentsLoading } = useGetStudents(sectionId);
  const { data: invoices, isLoading: invoicesLoading } = useGetStudentInvoices(
    studentId,
  );
  const voidPending = useVoidPendingPayment();
  const resolveRefund = useResolveRefund();

  const selectedStudent = useMemo(
    () => students?.find((s) => s.id === studentId) ?? null,
    [students, studentId],
  );

  // The section the generate sheet bills, resolved from the picker. Needed for
  // its `academicYearId`, which is what a fee structure is keyed by.
  const section = useMemo(
    () => sections?.find((s) => s.id === sectionId) ?? null,
    [sections, sectionId],
  );

  const onSelectSection = (id: string) => {
    setSectionId(id);
    setStudentId('');
  };

  const confirmVoidPending = (invoice: StudentInvoice) => {
    Alert.alert(
      'Void pending payment?',
      `The open pending payment on "${invoice.description ?? 'Fee Invoice'}" will be marked Failed so the student can start a fresh payment.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Void pending',
          style: 'destructive',
          onPress: () =>
            voidPending.mutate(
              { invoiceId: invoice.id },
              {
                onSuccess: () =>
                  Alert.alert(
                    'Pending payment voided',
                    'A new payment can now be started for this invoice.',
                  ),
                onError: (err) =>
                  Alert.alert('Could not void payment', errorMessage(err)),
              },
            ),
        },
      ],
    );
  };

  const confirmResolveRefund = (
    invoice: StudentInvoice,
    paymentId: string,
  ) => {
    const payment = invoice.payments.find((p) => p.id === paymentId);
    if (!payment) return;
    Alert.alert(
      'Mark refund resolved?',
      `Only do this after issuing the ${formatMoney(payment.refundAmount)} refund to the student. The payment will be marked Success and the refund cleared.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark resolved',
          onPress: () =>
            resolveRefund.mutate(
              { paymentId },
              {
                onSuccess: () =>
                  Alert.alert(
                    'Refund resolved',
                    'The payment is now marked Success.',
                  ),
                onError: (err) =>
                  Alert.alert('Could not resolve refund', errorMessage(err)),
              },
            ),
        },
      ],
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarClearance }}
      >
        <Text className="text-2xl font-bold text-gray-900 px-4 pt-4 pb-3">
          Fees
        </Text>

        <View className="flex-row mx-3 mb-3">
          <StatCard label="Pending Invoices" value={dashboard?.fees.pendingInvoices ?? 0} />
          <StatCard label="Sections" value={sections?.length ?? 0} />
        </View>

        <View className="mx-4 mb-4 bg-white rounded-2xl border border-gray-100 p-4">
          <Text className="text-xs font-semibold text-gray-400 tracking-wide">
            TOTAL OUTSTANDING
          </Text>
          <Text className="text-3xl font-extrabold text-gray-900 mt-1">
            {formatMoney(dashboard?.fees.amountPending ?? 0)}
          </Text>
          <Text className="text-xs text-gray-400 mt-1">
            Across all unpaid invoices in the college
          </Text>
        </View>

        <Text className="text-base font-semibold text-gray-900 px-4 mb-2">
          Student Invoices
        </Text>

        <GenerateInvoicesButton
          disabled={!sectionId || (students?.length ?? 0) === 0}
          onPress={() => setGenerating(true)}
        />
        {generating && section && (
          <GenerateInvoicesSheet
            sectionId={section.id}
            sectionName={section.name}
            academicYearId={section.academicYearId}
            academicYearLabel={section.academicYearLabel}
            studentCount={students?.length ?? 0}
            onClose={() => setGenerating(false)}
          />
        )}

        {sectionsLoading ? (
          <>
            <View style={{ marginTop: 12 }}>
              <SkeletonStatRow />
            </View>
            <MetricCardSkeleton />
            <View style={{ marginTop: 20 }}>
              <ChipRowSkeleton />
            </View>
          </>
        ) : sectionsError ? (
          <ErrorState
            title="Couldn't load sections"
            subtitle="Check your connection and try again."
            onRetry={() => refetchSections()}
          />
        ) : !sections || sections.length === 0 ? (
          <EmptyState
            icon="grid"
            title="No sections yet"
            subtitle="Sections appear once the college creates them."
          />
        ) : (
          <>
            <SectionPicker
              sections={sections}
              selectedId={sectionId}
              onSelect={onSelectSection}
            />

            {!sectionId ? (
              <EmptyState
                icon="users"
                title="Pick a section"
                subtitle="Choose a section to see its students."
              />
            ) : studentsLoading ? (
              <View style={{ marginTop: 20 }}>
                <ChipRowSkeleton count={5} />
              </View>
            ) : !students || students.length === 0 ? (
              <EmptyState
                icon="user-x"
                title="No students in this section"
                subtitle="Nobody has been enrolled here yet."
              />
            ) : (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{
                    paddingHorizontal: 16,
                    gap: 8,
                    paddingVertical: 12,
                  }}
                >
                  {students.map((s) => (
                    <StudentChip
                      key={s.id}
                      label={s.name ?? s.id}
                      selected={studentId === s.id}
                      onPress={() => setStudentId(s.id)}
                    />
                  ))}
                </ScrollView>

                <View className="mx-4 bg-white rounded-2xl border border-gray-100 overflow-hidden">
                  {!studentId ? (
                    <View className="items-center px-8 py-12">
                      <Feather name="user" size={24} color="#D1D5DB" />
                      <Text className="text-sm text-gray-400 mt-3 text-center">
                        Pick a student to see their invoices.
                      </Text>
                    </View>
                  ) : invoicesLoading ? (
                    <View style={{ padding: 16 }}>
                      <SkeletonList count={3} />
                    </View>
                  ) : !invoices || invoices.length === 0 ? (
                    <View className="items-center px-8 py-12">
                      <Text className="text-sm text-gray-400 mt-3 text-center">
                        {selectedStudent?.name ?? 'This student'} has no invoices
                        yet.
                      </Text>
                    </View>
                  ) : (
                    invoices.map((inv) => (
                      <InvoiceRow
                        key={inv.id}
                        invoice={inv}
                        onRecord={() => setRecording(inv)}
                        onVoidPending={() => confirmVoidPending(inv)}
                        onResolveRefund={(paymentId) =>
                          confirmResolveRefund(inv, paymentId)
                        }
                        voidingPending={
                          voidPending.isPending &&
                          voidPending.variables?.invoiceId === inv.id
                        }
                        resolvingPaymentId={
                          resolveRefund.isPending
                            ? resolveRefund.variables?.paymentId ?? null
                            : null
                        }
                      />
                    ))
                  )}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {recording ? (
        <RecordCashPaymentSheet
          invoice={recording}
          onClose={() => setRecording(null)}
        />
      ) : null}
    </SafeAreaView>
  );
};

const StudentChip = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => (
  <Pressable
    onPress={onPress}
    className="px-3 py-2 rounded-full border"
    style={{
      backgroundColor: selected ? '#2563EB' : '#FFFFFF',
      borderColor: selected ? '#2563EB' : '#E5E7EB',
    }}
  >
    <Text
      className="text-sm font-medium"
      style={{ color: selected ? '#FFFFFF' : '#374151' }}
    >
      {label}
    </Text>
  </Pressable>
);

export default FeesPage;
