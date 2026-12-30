import React, { useMemo } from 'react';
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import RequireStudentAccess from '@/components/inventory/RequireStudentAccess';
import { InventoryHeader } from '@/components/inventory/InventoryHeader';
import { Banner, Pill } from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import { useMyInventoryFines } from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { inventoryFineStatusTone } from '@/src/libs/inventory';
import { formatIstDateTime, formatRupees } from '@/src/libs/library';
import type { InventoryMyFine } from '@/src/types/inventory';

export default function InventoryMyFinesScreen() {
  return (
    <RequireStudentAccess>
      <InventoryMyFinesContent />
    </RequireStudentAccess>
  );
}

function InventoryMyFinesContent() {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ fineId?: string }>();
  const highlightFineId =
    typeof params.fineId === 'string' ? params.fineId : '';

  const query = useMyInventoryFines();
  const data = query.data;

  const { pending, settled } = useMemo(() => {
    const items = data?.items ?? [];
    return {
      pending: items.filter((fine) => fine.status === 'Pending'),
      settled: items.filter((fine) => fine.status !== 'Pending'),
    };
  }, [data]);

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };

  const renderFine = (fine: InventoryMyFine) => {
    const highlighted = !!highlightFineId && fine.id === highlightFineId;
    return (
      <View
        key={fine.id}
        style={{
          marginHorizontal: 16,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: highlighted ? '#2563EB' : '#F3F4F6',
          backgroundColor: '#FFFFFF',
          padding: 14,
        }}
      >
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-2">
            <Text className="text-[15px] font-semibold text-gray-900">
              {fine.writeOffRequest.quantity}{' '}
              {fine.writeOffRequest.item.unit} of{' '}
              {fine.writeOffRequest.item.name}
            </Text>
            <Text className="text-xs text-gray-500 mt-0.5">
              {fine.writeOffRequest.location.name} ·{' '}
              {fine.writeOffRequest.reason}
            </Text>
          </View>
          <View className="items-end">
            <Text
              className="text-base font-bold"
              style={{
                color: fine.status === 'Pending' ? '#DC2626' : '#111827',
              }}
            >
              {formatRupees(fine.amount)}
            </Text>
            <View className="mt-1">
              <Pill
                label={fine.status}
                color={inventoryFineStatusTone[fine.status]}
              />
            </View>
          </View>
        </View>
        <Text className="text-xs text-gray-400 mt-2">
          Added {formatIstDateTime(fine.createdAt)}
        </Text>
        {fine.status !== 'Pending' ? (
          <Text className="text-xs text-gray-500 mt-1">
            {fine.status}
            {fine.settledAt
              ? ` · ${formatIstDateTime(fine.settledAt)}`
              : ''}
          </Text>
        ) : null}
        {fine.note ? (
          <Text className="text-sm text-gray-600 mt-2">Note: {fine.note}</Text>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="Inventory fines"
        subtitle="Outstanding dues and your inventory fine history."
        onBack={back}
      />
      <View className="mx-4 mb-3">
        <Banner tone="info" title="Cash only — pay at the accounts counter">
          Inventory fines are collected in cash at the school office. There is
          no online payment; an admin or accountant marks a fine paid when cash
          is received.
        </Banner>
      </View>

      {query.isLoading ? (
        <CenteredLoader label="Loading your inventory fines…" />
      ) : query.isError ? (
        <ErrorState
          title="Couldn't load your inventory fines"
          subtitle={friendlyErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              tintColor="#2563EB"
            />
          }
        >
          <View className="flex-row mx-4 mb-3" style={{ gap: 10 }}>
            <View className="flex-1 rounded-2xl border border-gray-100 bg-white px-4 py-3">
              <Text className="text-xs text-gray-500">Total due</Text>
              <Text className="text-xl font-bold text-gray-900 mt-1">
                {formatRupees(data?.totalDue ?? 0)}
              </Text>
              <Text className="text-xs text-gray-400 mt-0.5">
                {pending.length} pending{' '}
                {pending.length === 1 ? 'fine' : 'fines'}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl border border-gray-100 bg-white px-4 py-3">
              <Text className="text-xs text-gray-500">Settled</Text>
              <Text className="text-xl font-bold text-gray-900 mt-1">
                {settled.length}
              </Text>
              <Text className="text-xs text-gray-400 mt-0.5">
                Paid or waived
              </Text>
            </View>
          </View>

          {pending.length === 0 && settled.length === 0 ? (
            <EmptyState
              icon="check-circle"
              title="No inventory fines"
              subtitle="You have no inventory fines on record."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {pending.length > 0 ? (
                <>
                  <Text className="text-base font-semibold text-gray-900 px-4 mt-2">
                    Pending
                  </Text>
                  {pending.map(renderFine)}
                </>
              ) : null}
              {settled.length > 0 ? (
                <>
                  <Text className="text-base font-semibold text-gray-900 px-4 mt-3">
                    History
                  </Text>
                  {settled.map(renderFine)}
                </>
              ) : null}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
