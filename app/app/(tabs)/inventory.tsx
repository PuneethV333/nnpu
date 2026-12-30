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
import { InventoryHeader } from '@/components/inventory/InventoryHeader';
import {
  Banner,
  Card,
  Pill,
  SectionTitle,
} from '@/components/ui/Primitives';
import { ErrorState } from '@/components/ui/Feedback';
import {
  useInventoryItems,
  useInventorySummary,
  useOutstandingIssues,
} from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { formatRupees } from '@/src/libs/library';
import { isDateOnly } from '@/src/libs/inventory';

const StatTile = ({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) => (
  <View
    style={{
      width: '48.5%',
      borderRadius: 16,
      borderWidth: 1,
      borderColor: '#F3F4F6',
      backgroundColor: '#FFFFFF',
      padding: 14,
      marginBottom: 10,
    }}
  >
    <Text className="text-xs text-gray-500">{label}</Text>
    <Text className="text-xl font-bold text-gray-900 mt-1">{value}</Text>
    {hint ? <Text className="text-[11px] text-gray-400 mt-0.5">{hint}</Text> : null}
  </View>
);

const ShortcutCard = ({
  icon,
  color,
  title,
  description,
  onPress,
}: {
  icon: keyof typeof Feather.glyphMap;
  color: string;
  title: string;
  description: string;
  onPress: () => void;
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    style={({ pressed }) => ({
      marginHorizontal: 16,
      marginBottom: 10,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: '#F3F4F6',
      backgroundColor: pressed ? '#F9FAFB' : '#FFFFFF',
      padding: 14,
      flexDirection: 'row',
      alignItems: 'center',
    })}
  >
    <View
      className="w-10 h-10 rounded-xl items-center justify-center"
      style={{ backgroundColor: color + '1A' }}
    >
      <Feather name={icon} size={18} color={color} />
    </View>
    <View className="flex-1 ml-3">
      <Text className="text-[15px] font-semibold text-gray-900">{title}</Text>
      <Text className="text-xs text-gray-500 mt-0.5">{description}</Text>
    </View>
    <Feather name="chevron-right" size={18} color="#9CA3AF" />
  </Pressable>
);

export default function InventoryScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryScreenContent />
    </RequireInventoryAccess>
  );
}

function InventoryScreenContent() {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');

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
  const summaryParams = useMemo(
    () =>
      rangeInverted
        ? {}
        : {
            ...(fromValid ? { from: trimmedFrom } : {}),
            ...(toValid ? { to: trimmedTo } : {}),
          },
    [rangeInverted, fromValid, toValid, trimmedFrom, trimmedTo],
  );

  const summaryQuery = useInventorySummary(summaryParams);
  const lowStockQuery = useInventoryItems({
    lowStock: true,
    active: true,
    page: 1,
    pageSize: 5,
  });
  const outstandingQuery = useOutstandingIssues();

  const summary = summaryQuery.data;
  const lowStock = lowStockQuery.data?.items ?? [];
  const outstanding = outstandingQuery.data ?? [];
  const refreshing =
    summaryQuery.isRefetching ||
    lowStockQuery.isRefetching ||
    outstandingQuery.isRefetching;
  const onRefresh = () => {
    void summaryQuery.refetch();
    void lowStockQuery.refetch();
    void outstandingQuery.refetch();
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="Inventory"
        subtitle="Stock levels, purchases, issues and outstanding returns."
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#2563EB"
          />
        }
      >
        <Card className="p-4">
          <Text className="text-xs font-semibold text-gray-400 tracking-wide mb-2">
            PURCHASE SPEND DATE RANGE (YYYY-MM-DD)
          </Text>
          <View className="flex-row" style={{ gap: 8 }}>
            <View className="flex-1">
              <Text className="text-[11px] text-gray-500 mb-1">From</Text>
              <TextInput
                value={fromInput}
                onChangeText={setFromInput}
                placeholder="2026-12-01"
                placeholderTextColor="#9CA3AF"
                autoCapitalize="none"
                keyboardType="numbers-and-punctuation"
                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </View>
            <View className="flex-1">
              <Text className="text-[11px] text-gray-500 mb-1">To</Text>
              <TextInput
                value={toInput}
                onChangeText={setToInput}
                placeholder="2026-12-31"
                placeholderTextColor="#9CA3AF"
                autoCapitalize="none"
                keyboardType="numbers-and-punctuation"
                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </View>
          </View>
          <Text className="text-[11px] text-gray-400 mt-2">
            Dates are interpreted in Asia/Kolkata. Stock counts are current totals.
          </Text>
        </Card>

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

        <SectionTitle title="Summary" />
        {summaryQuery.isLoading ? (
          <View className="mx-4 items-center py-6">
            <Text className="text-sm text-gray-400">Loading summary…</Text>
          </View>
        ) : summaryQuery.isError ? (
          <Card>
            <ErrorState
              title="Couldn't load the inventory summary"
              subtitle={friendlyErrorMessage(summaryQuery.error)}
              onRetry={() => void summaryQuery.refetch()}
            />
          </Card>
        ) : summary ? (
          <View className="mx-4 flex-row flex-wrap justify-between">
            <StatTile label="Items" value={String(summary.itemCount)} />
            <StatTile label="Low stock" value={String(summary.lowStockCount)} />
            <StatTile
              label="Outstanding issues"
              value={String(summary.outstandingCount)}
            />
            <StatTile
              label="Purchase spend"
              value={formatRupees(summary.purchaseSpend)}
              hint={fromValid || toValid ? 'In selected range' : 'All purchases'}
            />
          </View>
        ) : null}

        <SectionTitle title="Manage" />
        <ShortcutCard
          icon="box"
          color="#2563EB"
          title="Items"
          description="Search stock, add items and record movements"
          onPress={() => router.push('/inventory-items')}
        />
        <ShortcutCard
          icon="map-pin"
          color="#0EA5E9"
          title="Rooms & labs"
          description="Track items placed in classrooms and labs"
          onPress={() => router.push('/inventory-rooms')}
        />
        <ShortcutCard
          icon="folder"
          color="#16A34A"
          title="Categories"
          description="Add, rename or remove empty categories"
          onPress={() => router.push('/inventory-categories')}
        />
        <ShortcutCard
          icon="clock"
          color="#7C3AED"
          title="History"
          description="Every purchase, issue, return, write-off and adjustment"
          onPress={() => router.push('/inventory-history')}
        />
        <ShortcutCard
          icon="corner-up-left"
          color="#D97706"
          title="Outstanding issues"
          description="Record returns against issued stock"
          onPress={() => router.push('/inventory-outstanding')}
        />
        <ShortcutCard
          icon="clipboard"
          color="#DC2626"
          title="Write-off requests"
          description="Approve or reject reports from lab in-charges"
          onPress={() => router.push('/inventory-write-off-requests')}
        />
        <ShortcutCard
          icon="credit-card"
          color="#D97706"
          title="Fines"
          description="Collect cash payments or waive inventory fines"
          onPress={() => router.push('/inventory-fines')}
        />

        <SectionTitle title="Low stock" />
        {lowStockQuery.isLoading ? (
          <Text className="mx-4 text-sm text-gray-400 py-3">Loading…</Text>
        ) : lowStock.length === 0 ? (
          <Card className="p-4">
            <Text className="text-sm text-gray-500">
              No active item is at or below its reorder level.
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 8 }}>
            {lowStock.map((item) => (
              <Pressable
                key={item.id}
                onPress={() =>
                  router.push({
                    pathname: '/inventory-item',
                    params: { itemId: item.id },
                  })
                }
                accessibilityRole="button"
                style={({ pressed }) => ({
                  marginHorizontal: 16,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: pressed ? '#F9FAFB' : '#FFFFFF',
                  padding: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                })}
              >
                <View className="flex-1 pr-2">
                  <Text className="text-sm font-semibold text-gray-900">
                    {item.name}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {item.category?.name ?? 'Uncategorised'}
                  </Text>
                </View>
                <Pill
                  label={`${item.quantity} / ${item.reorderLevel} ${item.unit}`}
                  color="#DC2626"
                />
              </Pressable>
            ))}
          </View>
        )}

        <SectionTitle title="Outstanding issues" />
        {outstandingQuery.isLoading ? (
          <Text className="mx-4 text-sm text-gray-400 py-3">Loading…</Text>
        ) : outstanding.length === 0 ? (
          <Card className="p-4">
            <Text className="text-sm text-gray-500">
              Everything issued has been returned.
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 8 }}>
            {outstanding.slice(0, 5).map((issue) => (
              <Pressable
                key={issue.id}
                onPress={() => router.push('/inventory-outstanding')}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  marginHorizontal: 16,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: pressed ? '#F9FAFB' : '#FFFFFF',
                  padding: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                })}
              >
                <View className="flex-1 pr-2">
                  <Text className="text-sm font-semibold text-gray-900">
                    {issue.item.name}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {issue.issuedTo?.details?.name ??
                      issue.location?.name ??
                      '—'}
                  </Text>
                </View>
                <Pill
                  label={`${issue.remainingQuantity ?? 0} ${issue.item.unit} out`}
                  color="#D97706"
                />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
