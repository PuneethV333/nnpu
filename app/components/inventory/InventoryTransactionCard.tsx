import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Pill } from '@/components/ui/Primitives';
import { formatIstDateTime, formatRupees } from '@/src/libs/library';
import {
  transactionTypeLabel,
  transactionTypeTone,
} from '@/src/libs/inventory';
import type { InventoryTransaction } from '@/src/types/inventory';

export const InventoryTransactionCard = ({
  tx,
  showItem = true,
  onReturn,
  onOpenItem,
}: {
  tx: InventoryTransaction;
  showItem?: boolean;
  onReturn?: (issue: InventoryTransaction) => void;
  onOpenItem?: (itemId: string) => void;
}) => {
  const remaining = tx.remainingQuantity;
  const issuedTo =
    tx.issuedTo?.details?.name ?? tx.location?.name ?? null;
  return (
    <View
      style={{
        marginHorizontal: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        backgroundColor: '#FFFFFF',
        padding: 14,
      }}
    >
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-2">
          {showItem ? (
            <Pressable
              onPress={() => onOpenItem?.(tx.itemId)}
              disabled={!onOpenItem}
              accessibilityRole={onOpenItem ? 'button' : undefined}
            >
              <Text className="text-[15px] font-semibold text-gray-900">
                {tx.item.name}
              </Text>
            </Pressable>
          ) : null}
          <Text className="text-[11px] text-gray-400 mt-1">
            {formatIstDateTime(tx.createdAt)}
          </Text>
        </View>
        <Pill
          label={transactionTypeLabel[tx.type]}
          color={transactionTypeTone[tx.type]}
        />
      </View>

      <View className="flex-row items-center justify-between mt-2">
        <Text
          className="text-sm font-semibold"
          style={{ color: tx.delta > 0 ? '#16A34A' : '#DC2626' }}
        >
          {tx.delta > 0 ? '+' : ''}
          {tx.delta} {tx.item.unit}
        </Text>
        {tx.type === 'Issue' && remaining !== null ? (
          <Text className="text-xs text-gray-500">
            {remaining > 0 ? `${remaining} still out` : 'Fully returned'}
          </Text>
        ) : null}
      </View>

      {issuedTo || tx.note || (tx.type === 'Purchase' && tx.unitCost != null) ? (
        <View className="mt-2" style={{ gap: 2 }}>
          {issuedTo ? (
            <Text className="text-xs text-gray-700">Issued to: {issuedTo}</Text>
          ) : null}
          {tx.type === 'Purchase' && tx.unitCost != null ? (
            <Text className="text-xs text-gray-500">
              {formatRupees(tx.unitCost)} / {tx.item.unit}
              {tx.vendorName ? ` · ${tx.vendorName}` : ''}
              {tx.billNumber ? ` · Bill ${tx.billNumber}` : ''}
            </Text>
          ) : null}
          {tx.note ? (
            <Text className="text-xs text-gray-500">{tx.note}</Text>
          ) : null}
          {tx.returnedQuantity > 0 && tx.type === 'Issue' ? (
            <Text className="text-xs text-gray-500">
              Returned {tx.returnedQuantity}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View className="flex-row items-center justify-between mt-3">
        <Text className="text-[11px] text-gray-400 flex-1">
          Recorded by {tx.recordedBy.details?.name ?? '—'}
        </Text>
        {onReturn && remaining !== null && remaining > 0 ? (
          <Pressable
            onPress={() => onReturn(tx)}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              borderRadius: 10,
              borderWidth: 1,
              borderColor: '#BFDBFE',
              backgroundColor: pressed ? '#EFF6FF' : '#FFFFFF',
              paddingHorizontal: 10,
              paddingVertical: 7,
              gap: 6,
            })}
          >
            <Feather name="corner-up-left" size={13} color="#2563EB" />
            <Text className="text-xs font-semibold text-blue-600">Return</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};
