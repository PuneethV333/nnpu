import React, { useEffect, useMemo, useState } from 'react';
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
import { InventoryItemFormSheet } from '@/components/inventory/InventoryItemFormSheet';
import {
  Banner,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import {
  useInventoryCategories,
  useInventoryItems,
} from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';

const PAGE_SIZE = 20;

const Chip = ({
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

export default function InventoryItemsScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryItemsContent />
    </RequireInventoryAccess>
  );
}

function InventoryItemsContent() {
  const router = useRouter();
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const categoriesQuery = useInventoryCategories(true);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );

  const params = useMemo(
    () => ({
      ...(search ? { search } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(lowStockOnly ? { lowStock: true } : {}),
      ...(showInactive ? {} : { active: true }),
      page,
      pageSize: PAGE_SIZE,
    }),
    [search, categoryId, lowStockOnly, showInactive, page],
  );
  const query = useInventoryItems(params);
  const items = query.data?.items ?? [];
  const totalPages = query.data?.totalPages ?? 0;
  const total = query.data?.total ?? 0;

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="Items"
        subtitle="Stock changes only through purchases, issues, returns, write-offs and adjustments."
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
        {notice ? (
          <View className="mx-4 mb-3">
            <Banner tone="success" title="Done">
              {notice}
            </Banner>
          </View>
        ) : null}

        <View className="mx-4 flex-row items-center" style={{ gap: 8 }}>
          <View className="flex-1 flex-row items-center rounded-xl border border-gray-200 bg-white px-3">
            <Feather name="search" size={16} color="#9CA3AF" />
            <TextInput
              value={searchInput}
              onChangeText={setSearchInput}
              placeholder="Search name or shelf…"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
              className="flex-1 py-2.5 px-2 text-[15px] text-gray-900"
            />
          </View>
          <PrimaryButton
            label="Add item"
            icon="plus"
            onPress={() => setCreating(true)}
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
          <Chip
            label="All categories"
            active={categoryId === ''}
            onPress={() => {
              setCategoryId('');
              setPage(1);
            }}
          />
          {categories.map((category) => (
            <Chip
              key={category.id}
              label={category.name}
              active={categoryId === category.id}
              onPress={() => {
                setCategoryId(category.id);
                setPage(1);
              }}
            />
          ))}
        </ScrollView>

        <View className="mx-4 flex-row flex-wrap mb-3" style={{ gap: 8 }}>
          <Chip
            label="Low stock only"
            active={lowStockOnly}
            onPress={() => {
              setLowStockOnly((current) => !current);
              setPage(1);
            }}
          />
          <Chip
            label="Include inactive"
            active={showInactive}
            onPress={() => {
              setShowInactive((current) => !current);
              setPage(1);
            }}
          />
        </View>

        {query.isLoading ? (
          <CenteredLoader label="Loading items…" />
        ) : query.isError ? (
          <ErrorState
            title="Couldn't load items"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon="box"
            title="No items match these filters"
            subtitle="Add an item, then record opening stock with an adjustment or a purchase."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {items.map((item) => (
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
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: pressed ? '#F9FAFB' : '#FFFFFF',
                  padding: 14,
                })}
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-[15px] font-semibold text-gray-900">
                      {item.name}
                    </Text>
                    <Text className="text-xs text-gray-500 mt-0.5">
                      {item.category?.name ?? 'Uncategorised'}
                      {item.shelf ? ` · ${item.shelf}` : ''}
                    </Text>
                  </View>
                  <View className="items-end">
                    <Text className="text-sm font-semibold text-gray-900 tabular-nums">
                      {item.quantity} {item.unit}
                    </Text>
                    {item.totalOwned > item.quantity ? (
                      <Text className="text-[11px] text-gray-400">
                        {item.totalOwned} owned
                      </Text>
                    ) : null}
                  </View>
                </View>
                <View className="flex-row flex-wrap items-center mt-2" style={{ gap: 6 }}>
                  {item.isLowStock ? (
                    <Pill label="Low stock" color="#DC2626" />
                  ) : null}
                  {item.isReturnable ? (
                    <Pill label="Returnable" color="#2563EB" />
                  ) : null}
                  {!item.isActive ? (
                    <Pill label="Inactive" color="#6B7280" />
                  ) : null}
                  <Text className="text-[11px] text-gray-400 ml-1">
                    Reorder at {item.reorderLevel} {item.unit}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {total > 0 ? (
          <View
            className="flex-row items-center justify-center mt-4 px-4"
            style={{ gap: 12 }}
          >
            <Pressable
              onPress={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              accessibilityRole="button"
              accessibilityState={{ disabled: page <= 1 }}
              className={`rounded-xl border border-gray-200 bg-white px-4 py-2 ${
                page <= 1 ? 'opacity-40' : ''
              }`}
            >
              <Text className="text-sm font-semibold text-gray-700">Previous</Text>
            </Pressable>
            <Text className="text-xs text-gray-500">
              Page {page} of {Math.max(totalPages, 1)} · {total} items
            </Text>
            <Pressable
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              accessibilityRole="button"
              accessibilityState={{ disabled: page >= totalPages }}
              className={`rounded-xl border border-gray-200 bg-white px-4 py-2 ${
                page >= totalPages ? 'opacity-40' : ''
              }`}
            >
              <Text className="text-sm font-semibold text-gray-700">Next</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {creating ? (
        <InventoryItemFormSheet
          item={null}
          categories={categories}
          onClose={() => setCreating(false)}
          onSaved={(message) => setNotice(message)}
        />
      ) : null}
    </SafeAreaView>
  );
}
