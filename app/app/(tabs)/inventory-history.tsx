import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import RequireInventoryAccess from '@/components/inventory/RequireInventoryAccess';
import {
  InventoryHeader,
  useInventoryBack,
} from '@/components/inventory/InventoryHeader';
import { InventoryTransactionCard } from '@/components/inventory/InventoryTransactionCard';
import { Banner, BottomSheet } from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import {
  useInventoryItems,
  useInventoryStaff,
  useInventoryTransactions,
} from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  isDateOnly,
  transactionTypeLabel,
} from '@/src/libs/inventory';
import type { InventoryTransactionType } from '@/src/types/inventory';

const PAGE_SIZE = 20;
const TYPES: InventoryTransactionType[] = [
  'Purchase',
  'Issue',
  'Return',
  'WriteOff',
  'Adjustment',
];

const FilterChip = ({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityState={{ selected: active }}
    style={({ pressed }) => ({
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: active ? '#2563EB' : '#E5E7EB',
      backgroundColor: active ? '#2563EB' : pressed ? '#E5E7EB' : '#FFFFFF',
      paddingHorizontal: 12,
      paddingVertical: 7,
    })}
  >
    <Text
      className="text-xs font-semibold"
      style={{ color: active ? '#FFFFFF' : '#374151' }}
    >
      {label}
    </Text>
  </Pressable>
);

const PickerButton = ({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    style={({ pressed }) => ({
      flex: 1,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: '#E5E7EB',
      backgroundColor: pressed ? '#F3F4F6' : '#FFFFFF',
      paddingHorizontal: 12,
      paddingVertical: 10,
    })}
  >
    <Text className="text-[11px] text-gray-500">{label}</Text>
    <View className="flex-row items-center justify-between mt-1">
      <Text className="text-sm text-gray-900 flex-1 pr-2" numberOfLines={1}>
        {value}
      </Text>
      <Feather name="chevron-down" size={15} color="#9CA3AF" />
    </View>
  </Pressable>
);

export default function InventoryHistoryScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryHistoryContent />
    </RequireInventoryAccess>
  );
}

function InventoryHistoryContent() {
  const router = useRouter();
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const [itemId, setItemId] = useState('');
  const [type, setType] = useState<'' | InventoryTransactionType>('');
  const [personId, setPersonId] = useState('');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [page, setPage] = useState(1);
  const [picker, setPicker] = useState<'item' | 'person' | null>(null);

  const trimmedFrom = fromInput.trim();
  const trimmedTo = toInput.trim();
  const fromMalformed = trimmedFrom !== '' && !isDateOnly(trimmedFrom);
  const toMalformed = trimmedTo !== '' && !isDateOnly(trimmedTo);
  const rangeInverted =
    !fromMalformed &&
    !toMalformed &&
    trimmedFrom !== '' &&
    trimmedTo !== '' &&
    trimmedFrom > trimmedTo;
  const fromValid = trimmedFrom !== '' && !fromMalformed;
  const toValid = trimmedTo !== '' && !toMalformed;

  const itemsQuery = useInventoryItems({ page: 1, pageSize: 100 });
  const staffQuery = useInventoryStaff(true);
  const items = itemsQuery.data?.items ?? [];
  const staff = staffQuery.data ?? [];

  const params = useMemo(
    () => ({
      ...(itemId ? { itemId } : {}),
      ...(type ? { type } : {}),
      ...(personId ? { personId } : {}),
      ...(!rangeInverted && fromValid ? { from: trimmedFrom } : {}),
      ...(!rangeInverted && toValid ? { to: trimmedTo } : {}),
      page,
      pageSize: PAGE_SIZE,
    }),
    [
      itemId,
      type,
      personId,
      rangeInverted,
      fromValid,
      toValid,
      trimmedFrom,
      trimmedTo,
      page,
    ],
  );
  const query = useInventoryTransactions(params);
  const transactions = query.data?.items ?? [];
  const totalPages = query.data?.totalPages ?? 0;
  const total = query.data?.total ?? 0;
  const hasFilters = Boolean(
    itemId || type || personId || fromInput.trim() || toInput.trim(),
  );

  const selectedItemName =
    items.find((item) => item.id === itemId)?.name ?? 'All items';
  const selectedPersonName =
    staff.find((person) => person.id === personId)?.name ?? 'Anyone';

  const clearFilters = () => {
    setItemId('');
    setType('');
    setPersonId('');
    setFromInput('');
    setToInput('');
    setPage(1);
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="History"
        subtitle="Every stock movement, newest first."
        onBack={back}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor="#2563EB"
          />
        }
      >
        <View className="mx-4 flex-row" style={{ gap: 8 }}>
          <PickerButton
            label="ITEM"
            value={selectedItemName}
            onPress={() => setPicker('item')}
          />
          <PickerButton
            label="PERSON (issued / recorded)"
            value={selectedPersonName}
            onPress={() => setPicker('person')}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            gap: 8,
            paddingVertical: 10,
          }}
        >
          <FilterChip
            label="All types"
            active={type === ''}
            onPress={() => {
              setType('');
              setPage(1);
            }}
          />
          {TYPES.map((option) => (
            <FilterChip
              key={option}
              label={transactionTypeLabel[option]}
              active={type === option}
              onPress={() => {
                setType(option);
                setPage(1);
              }}
            />
          ))}
        </ScrollView>

        <View className="mx-4 flex-row" style={{ gap: 8 }}>
          <View className="flex-1">
            <Text className="text-[11px] text-gray-500 mb-1">
              From (YYYY-MM-DD)
            </Text>
            <TextInput
              value={fromInput}
              onChangeText={(value) => {
                setFromInput(value);
                setPage(1);
              }}
              placeholder="2026-12-01"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </View>
          <View className="flex-1">
            <Text className="text-[11px] text-gray-500 mb-1">
              To (YYYY-MM-DD)
            </Text>
            <TextInput
              value={toInput}
              onChangeText={(value) => {
                setToInput(value);
                setPage(1);
              }}
              placeholder="2026-12-31"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </View>
        </View>
        <Text className="text-[11px] text-gray-400 mx-4 mt-2">
          Dates use Asia/Kolkata.
        </Text>

        {hasFilters ? (
          <Pressable
            onPress={clearFilters}
            accessibilityRole="button"
            className="mx-4 mt-2 self-start"
          >
            <Text className="text-xs font-semibold text-blue-600">
              Clear filters
            </Text>
          </Pressable>
        ) : null}

        {fromMalformed || toMalformed ? (
          <View className="mx-4 mt-3">
            <Banner tone="warning" title="Invalid date">
              Use YYYY-MM-DD, for example 2026-12-31.
            </Banner>
          </View>
        ) : null}
        {rangeInverted ? (
          <View className="mx-4 mt-3">
            <Banner tone="warning" title="Invalid date range">
              From must not be after To.
            </Banner>
          </View>
        ) : null}

        <View className="mt-4">
          {query.isLoading ? (
            <CenteredLoader label="Loading history…" />
          ) : query.isError ? (
            <ErrorState
              title="Couldn't load inventory history"
              subtitle={friendlyErrorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : transactions.length === 0 ? (
            <EmptyState
              icon="clock"
              title="No transactions match these filters"
              subtitle="Try a wider date range or clear the filters."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {transactions.map((tx) => (
                <InventoryTransactionCard
                  key={tx.id}
                  tx={tx}
                  onOpenItem={(id) =>
                    router.push({
                      pathname: '/inventory-item',
                      params: { itemId: id },
                    })
                  }
                />
              ))}
            </View>
          )}
        </View>

        {total > 0 ? (
          <View
            className="flex-row items-center justify-center mt-4 px-4"
            style={{ gap: 12 }}
          >
            <Pressable
              onPress={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              style={{
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 12,
                paddingVertical: 8,
                opacity: page <= 1 ? 0.4 : 1,
              }}
            >
              <Text className="text-xs font-semibold text-gray-700">
                Previous
              </Text>
            </Pressable>
            <Text className="text-xs text-gray-500">
              Page {page} of {Math.max(totalPages, 1)} · {total} transactions
            </Text>
            <Pressable
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              style={{
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 12,
                paddingVertical: 8,
                opacity: page >= totalPages ? 0.4 : 1,
              }}
            >
              <Text className="text-xs font-semibold text-gray-700">Next</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {picker === 'item' ? (
        <BottomSheet title="Filter by item" onClose={() => setPicker(null)}>
          <Pressable
            onPress={() => {
              setItemId('');
              setPage(1);
              setPicker(null);
            }}
            style={{
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: '#F3F4F6',
            }}
          >
            <Text className="text-sm font-semibold text-gray-900">
              All items
            </Text>
          </Pressable>
          {items.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                setItemId(item.id);
                setPage(1);
                setPicker(null);
              }}
              style={{
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text className="text-sm text-gray-900">{item.name}</Text>
              {itemId === item.id ? (
                <Feather name="check" size={16} color="#2563EB" />
              ) : null}
            </Pressable>
          ))}
        </BottomSheet>
      ) : null}

      {picker === 'person' ? (
        <BottomSheet title="Filter by person" onClose={() => setPicker(null)}>
          <Pressable
            onPress={() => {
              setPersonId('');
              setPage(1);
              setPicker(null);
            }}
            style={{
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: '#F3F4F6',
            }}
          >
            <Text className="text-sm font-semibold text-gray-900">Anyone</Text>
          </Pressable>
          {staff.map((person) => (
            <Pressable
              key={person.id}
              onPress={() => {
                setPersonId(person.id);
                setPage(1);
                setPicker(null);
              }}
              style={{
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text className="text-sm text-gray-900">
                {person.name ?? 'Unnamed staff'}
              </Text>
              {personId === person.id ? (
                <Feather name="check" size={16} color="#2563EB" />
              ) : null}
            </Pressable>
          ))}
        </BottomSheet>
      ) : null}
    </SafeAreaView>
  );
}
