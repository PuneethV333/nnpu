import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import RequireInventoryAccess from '@/components/inventory/RequireInventoryAccess';
import {
  InventoryHeader,
  useInventoryBack,
} from '@/components/inventory/InventoryHeader';
import { InventoryItemFormSheet } from '@/components/inventory/InventoryItemFormSheet';
import {
  AdjustSheet,
  IssueSheet,
  PurchaseSheet,
  ReturnSheet,
  WriteOffSheet,
} from '@/components/inventory/InventoryTransactionSheets';
import { InventoryTransactionCard } from '@/components/inventory/InventoryTransactionCard';
import {
  Banner,
  Card,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import {
  useDeactivateInventoryItem,
  useInventoryCategories,
  useInventoryItem,
  useInventoryTransactions,
  useReactivateInventoryItem,
} from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import type { InventoryTransaction } from '@/src/types/inventory';

type Action = 'purchase' | 'issue' | 'writeoff' | 'adjust' | null;

const FieldRow = ({ label, value }: { label: string; value: string }) => (
  <View className="flex-row justify-between py-2.5 border-b border-gray-100 last:border-b-0">
    <Text className="text-xs font-semibold text-gray-400 tracking-wide">
      {label.toUpperCase()}
    </Text>
    <Text className="text-sm text-gray-900 flex-1 text-right ml-3">
      {value}
    </Text>
  </View>
);

const ActionButton = ({
  label,
  icon,
  onPress,
  disabled,
  tone = 'neutral',
}: {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'neutral' | 'danger' | 'blue';
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled: !!disabled }}
    style={({ pressed }) => ({
      flexGrow: 1,
      flexBasis: '47%',
      borderRadius: 12,
      borderWidth: 1,
      borderColor:
        tone === 'danger'
          ? '#FECACA'
          : tone === 'blue'
            ? '#2563EB'
            : '#E5E7EB',
      backgroundColor:
        tone === 'danger'
          ? pressed
            ? '#FEE2E2'
            : '#FEF2F2'
          : tone === 'blue'
            ? pressed
              ? '#1D4ED8'
              : '#2563EB'
            : pressed
              ? '#E5E7EB'
              : '#FFFFFF',
      paddingVertical: 10,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      opacity: disabled ? 0.4 : 1,
    })}
  >
    <Feather
      name={icon}
      size={15}
      color={
        tone === 'danger'
          ? '#B91C1C'
          : tone === 'blue'
            ? '#FFFFFF'
            : '#374151'
      }
    />
    <Text
      className="text-xs font-semibold"
      style={{
        color:
          tone === 'danger'
            ? '#B91C1C'
            : tone === 'blue'
              ? '#FFFFFF'
              : '#374151',
      }}
    >
      {label}
    </Text>
  </Pressable>
);

export default function InventoryItemScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryItemContent />
    </RequireInventoryAccess>
  );
}

function InventoryItemContent() {
  const router = useRouter();
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ itemId?: string }>();
  const itemId = typeof params.itemId === 'string' ? params.itemId : '';

  const itemQuery = useInventoryItem(itemId);
  const item = itemQuery.data;
  const [page, setPage] = useState(1);
  const txParams = useMemo(
    () => ({ itemId, page, pageSize: 10 }),
    [itemId, page],
  );
  const txQuery = useInventoryTransactions(txParams, !!item);
  const categoriesQuery = useInventoryCategories(true);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );

  const deactivate = useDeactivateInventoryItem();
  const reactivate = useReactivateInventoryItem();
  const [action, setAction] = useState<Action>(null);
  const [editing, setEditing] = useState(false);
  const [returning, setReturning] = useState<InventoryTransaction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const transactions = txQuery.data?.items ?? [];
  const totalPages = txQuery.data?.totalPages ?? 0;

  const confirmToggleActive = () => {
    if (!item) return;
    setError(null);
    if (item.isActive) {
      Alert.alert(
        'Deactivate item',
        `Deactivate ${item.name}? It will disappear from default item lists and reject new purchases and issues. History is kept.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Deactivate',
            style: 'destructive',
            onPress: () => {
              deactivate.mutate(item.id, {
                onSuccess: () => setNotice(`${item.name} deactivated.`),
                onError: (err) => setError(friendlyErrorMessage(err)),
              });
            },
          },
        ],
      );
    } else {
      Alert.alert(
        'Reactivate item',
        `Reactivate ${item.name}? It will appear in active lists and accept purchases and issues again.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Reactivate',
            onPress: () => {
              reactivate.mutate(item.id, {
                onSuccess: () => setNotice(`${item.name} reactivated.`),
                onError: (err) => setError(friendlyErrorMessage(err)),
              });
            },
          },
        ],
      );
    }
  };

  if (itemQuery.isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <InventoryHeader title="Item" onBack={back} />
        <CenteredLoader label="Loading item…" />
      </SafeAreaView>
    );
  }

  if (itemQuery.isError || !item) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <InventoryHeader title="Item" onBack={back} />
        <ErrorState
          title="Couldn't load this item"
          subtitle={friendlyErrorMessage(itemQuery.error)}
          onRetry={() => void itemQuery.refetch()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title={item.name}
        subtitle={`${item.category?.name ?? 'Uncategorised'} · ${item.unit}`}
        onBack={back}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={itemQuery.isRefetching || txQuery.isRefetching}
            onRefresh={() => {
              void itemQuery.refetch();
              void txQuery.refetch();
            }}
            tintColor="#2563EB"
          />
        }
      >
        {notice ? (
          <View className="mx-4 mb-3">
            <Banner tone="success" title="Done">
              {notice}
            </Banner>
          </View>
        ) : null}
        {error ? (
          <View className="mx-4 mb-3">
            <Banner tone="danger" title="Action failed">
              {error}
            </Banner>
          </View>
        ) : null}
        {item.isLowStock ? (
          <View className="mx-4 mb-3">
            <Banner tone="warning" title="Low stock">
              {`${item.quantity} ${item.unit} spare in store — at or below reorder level ${item.reorderLevel} ${item.unit}.`}
            </Banner>
          </View>
        ) : null}
        {!item.isActive ? (
          <View className="mx-4 mb-3">
            <Banner tone="info" title="Inactive item">
              Purchases and issues are blocked. Returns, write-offs and adjustments are still accepted.
            </Banner>
          </View>
        ) : null}

        <Card className="p-4">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-3xl font-bold text-gray-900">
              {item.quantity}{' '}
              <Text className="text-base font-medium text-gray-500">
                {item.unit} spare in store
              </Text>
            </Text>
          </View>
          <View className="flex-row flex-wrap mb-2" style={{ gap: 6 }}>
            <Pill
              label={item.isActive ? 'Active' : 'Inactive'}
              color={item.isActive ? '#16A34A' : '#6B7280'}
            />
            {item.isLowStock ? (
              <Pill label="Low stock" color="#DC2626" />
            ) : null}
            <Pill
              label={item.isReturnable ? 'Returnable' : 'Consumable'}
              color={item.isReturnable ? '#2563EB' : '#6B7280'}
            />
          </View>
          <FieldRow label="Total owned" value={`${item.totalOwned} ${item.unit}`} />
          <FieldRow label="Category" value={item.category?.name ?? 'Uncategorised'} />
          <FieldRow label="Reorder level" value={`${item.reorderLevel} ${item.unit}`} />
          <FieldRow label="Shelf" value={item.shelf ?? '—'} />
        </Card>

        <View className="mx-4 mt-3 flex-row flex-wrap" style={{ gap: 8 }}>
          <ActionButton
            label="Purchase"
            icon="shopping-cart"
            tone="blue"
            disabled={!item.isActive}
            onPress={() => setAction('purchase')}
          />
          <ActionButton
            label="Issue"
            icon="corner-up-right"
            disabled={!item.isActive}
            onPress={() => setAction('issue')}
          />
          <ActionButton
            label="Adjust stock"
            icon="sliders"
            onPress={() => setAction('adjust')}
          />
          <ActionButton
            label="Write off"
            icon="trash-2"
            tone="danger"
            onPress={() => setAction('writeoff')}
          />
          <ActionButton
            label="Edit item"
            icon="edit-2"
            onPress={() => setEditing(true)}
          />
          <ActionButton
            label={item.isActive ? 'Deactivate' : 'Reactivate'}
            icon={item.isActive ? 'archive' : 'rotate-ccw'}
            disabled={deactivate.isPending || reactivate.isPending}
            onPress={confirmToggleActive}
          />
        </View>

        <View className="px-4 mt-5 mb-2 flex-row items-center justify-between">
          <Text className="text-base font-semibold text-gray-900">In rooms</Text>
          <Text className="text-xs text-gray-500">
            {`${item.locations?.length ?? 0} room${(item.locations?.length ?? 0) === 1 ? '' : 's'}`}
          </Text>
        </View>
        {(item.locations?.length ?? 0) === 0 ? (
          <Card className="mx-4 p-4">
            <Text className="text-sm text-gray-500">
              No units of this item are currently placed in a room or lab.
            </Text>
          </Card>
        ) : (
          <View className="mx-4" style={{ gap: 8 }}>
            {(item.locations ?? []).map((entry) => (
              <Pressable
                key={entry.locationId}
                onPress={() =>
                  router.push({
                    pathname: '/inventory-room',
                    params: { locationId: entry.locationId },
                  })
                }
                accessibilityRole="button"
                style={({ pressed }) => ({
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
                    {entry.locationName}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {entry.locationType}
                  </Text>
                </View>
                <Text className="text-sm font-semibold text-gray-900 tabular-nums">
                  {entry.quantity} {item.unit}
                </Text>
                <Feather name="chevron-right" size={16} color="#9CA3AF" />
              </Pressable>
            ))}
          </View>
        )}

        <View className="px-4 mt-5 mb-2 flex-row items-center justify-between">
          <Text className="text-base font-semibold text-gray-900">History</Text>
          <Text className="text-xs text-gray-500">
            {txQuery.data ? `${txQuery.data.total} movements` : ''}
          </Text>
        </View>

        {txQuery.isLoading ? (
          <CenteredLoader label="Loading history…" />
        ) : txQuery.isError ? (
          <ErrorState
            title="Couldn't load item history"
            subtitle={friendlyErrorMessage(txQuery.error)}
            onRetry={() => void txQuery.refetch()}
          />
        ) : transactions.length === 0 ? (
          <EmptyState
            icon="clock"
            title="No movements yet"
            subtitle="Record a purchase or opening-stock adjustment to set its quantity."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {transactions.map((tx) => (
              <InventoryTransactionCard
                key={tx.id}
                tx={tx}
                showItem={false}
                onReturn={
                  item.isReturnable ? (issue) => setReturning(issue) : undefined
                }
              />
            ))}
          </View>
        )}

        {totalPages > 1 ? (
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
              Page {page} of {totalPages}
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

        <View className="mx-4 mt-6">
          <PrimaryButton
            label="Back to items"
            icon="list"
            onPress={() => router.push('/inventory-items')}
          />
        </View>
      </ScrollView>

      {editing ? (
        <InventoryItemFormSheet
          item={item}
          categories={categories}
          onClose={() => setEditing(false)}
          onSaved={(message) => setNotice(message)}
        />
      ) : null}
      {action === 'purchase' ? (
        <PurchaseSheet
          item={item}
          onClose={() => setAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
      {action === 'issue' ? (
        <IssueSheet
          item={item}
          onClose={() => setAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
      {action === 'writeoff' ? (
        <WriteOffSheet
          item={item}
          onClose={() => setAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
      {action === 'adjust' ? (
        <AdjustSheet
          item={item}
          onClose={() => setAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
      {returning ? (
        <ReturnSheet
          issue={returning}
          onClose={() => setReturning(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
    </SafeAreaView>
  );
}
