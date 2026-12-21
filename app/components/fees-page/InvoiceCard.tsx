import React from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { StudentInvoice } from '@/src/types/fees';
import { formatDate, formatMoney } from '@/src/libs/money';
import StatusBadge from './StatusBadge';

/**
 * Labels for `feeBreakdown`. `tuition` is what the school now calls the academic
 * fee (see `FeeStructureForm`), so the card says the same thing the admin
 * entered. Zero amounts are skipped, which is most of them: transport and hostel
 * are not billed through the app.
 */
const FEE_ROWS: { key: keyof StudentInvoice['feeBreakdown']; label: string }[] = [
  { key: 'tuition', label: 'Academic Fee' },
  { key: 'exam', label: 'Exam Fee' },
  { key: 'transport', label: 'Transport Fee' },
  { key: 'hostel', label: 'Hostel Fee' },
  { key: 'other', label: 'Other Fee' },
];

interface InvoiceCardProps {
  invoice: StudentInvoice;
  onPay: (invoice: StudentInvoice) => void;
  isPaying: boolean;
}

/**
 * `dueDate` deserializes from a Postgres `@db.Date` as UTC midnight, so an
 * invoice due *today* would compare as already past against `new Date()`.
 * Normalise both sides to UTC midnight: strictly-earlier means genuinely
 * overdue.
 */
const startOfUtcToday = () => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
};

const InvoiceCard = ({ invoice, onPay, isPaying }: InvoiceCardProps) => {
  const pending = invoice.totalAmount - invoice.paidAmount;
  const isOverdue =
    invoice.status !== 'Paid' && invoice.dueDate < startOfUtcToday();
  const refundPending = invoice.payments.reduce(
    (sum, payment) =>
      payment.status === 'RefundRequired' ? sum + payment.refundAmount : sum,
    0,
  );

  return (
    <View className="bg-white rounded-2xl border border-gray-100 mx-4 mb-4 p-4">
      <View className="flex-row items-start justify-between">
        <View>
          <Text className="text-base font-bold text-gray-900">
            {invoice.description ?? 'Fee Invoice'}
          </Text>
          <View className="flex-row items-center gap-1 mt-1">
            <Feather name={isOverdue ? 'alert-circle' : 'calendar'} size={12} color={isOverdue ? '#DC2626' : '#9CA3AF'} />
            <Text className={`text-xs ${isOverdue ? 'text-red-500 font-semibold' : 'text-gray-400'}`}>
              {isOverdue ? 'Overdue — was due ' : 'Due '}
              {formatDate(invoice.dueDate)}
            </Text>
          </View>
        </View>
        <StatusBadge status={invoice.status} />
      </View>

      <View className="mt-4 pt-3 border-t border-gray-100">
        {FEE_ROWS.map(({ key, label }) => {
          const amount = invoice.feeBreakdown[key];
          if (amount === 0) return null;
          return (
            <View key={key} className="flex-row items-center justify-between py-1">
              <Text className="text-sm text-gray-500">{label}</Text>
              <Text className="text-sm text-gray-700">{formatMoney(amount)}</Text>
            </View>
          );
        })}
      </View>

      <View className="mt-3 pt-3 border-t border-gray-100">
        <View className="flex-row items-center justify-between">
          <Text className="text-sm font-semibold text-gray-500">Total</Text>
          <Text className="text-sm font-bold text-gray-900">{formatMoney(invoice.totalAmount)}</Text>
        </View>
        <View className="flex-row items-center justify-between mt-1">
          <Text className="text-sm font-semibold text-gray-500">Paid</Text>
          <Text className="text-sm font-bold text-green-600">{formatMoney(invoice.paidAmount)}</Text>
        </View>
        {pending > 0 && (
          <View className="flex-row items-center justify-between mt-1">
            <Text className="text-sm font-semibold text-gray-500">Pending</Text>
            <Text className="text-sm font-bold text-red-600">{formatMoney(pending)}</Text>
          </View>
        )}
      </View>

      {refundPending > 0 ? (
        <View className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
          <Text className="text-xs font-semibold text-amber-800">
            Refund pending: {formatMoney(refundPending)}
          </Text>
          <Text className="text-xs text-amber-700 mt-0.5 leading-4">
            This payment was more than your balance. The office will refund the
            excess.
          </Text>
        </View>
      ) : null}

      {pending > 0 && (
        <Pressable
          onPress={() => onPay(invoice)}
          disabled={isPaying}
          className="mt-4 bg-blue-600 rounded-xl py-3 items-center flex-row justify-center gap-2"
        >
          {isPaying ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Feather name="credit-card" size={16} color="#FFFFFF" />
              <Text className="text-white font-bold text-[15px]">
                Pay {formatMoney(pending)}
              </Text>
            </>
          )}
        </Pressable>
      )}
    </View>
  );
};

export default InvoiceCard;