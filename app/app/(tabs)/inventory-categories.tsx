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
import RequireInventoryAccess from '@/components/inventory/RequireInventoryAccess';
import {
  InventoryHeader,
  useInventoryBack,
} from '@/components/inventory/InventoryHeader';
import {
  Banner,
  BottomSheet,
  Field,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import {
  useCreateInventoryCategory,
  useDeleteInventoryCategory,
  useInventoryCategories,
  useUpdateInventoryCategory,
} from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import type { InventoryCategory } from '@/src/types/inventory';

export default function InventoryCategoriesScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryCategoriesContent />
    </RequireInventoryAccess>
  );
}

function InventoryCategoriesContent() {
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const query = useInventoryCategories(true);
  const categories = useMemo(() => query.data ?? [], [query.data]);
  const createCategory = useCreateInventoryCategory();
  const updateCategory = useUpdateInventoryCategory();
  const deleteCategory = useDeleteInventoryCategory();

  const [form, setForm] = useState<{ id: string | null; name: string } | null>(
    null,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saving = createCategory.isPending || updateCategory.isPending;

  const submitForm = () => {
    if (!form) return;
    setFormError(null);
    const name = form.name.trim();
    if (!name) {
      setFormError('Category name is required.');
      return;
    }
    const onSuccess = () => {
      setNotice(form.id ? 'Category renamed.' : 'Category created.');
      setForm(null);
    };
    const onError = (err: unknown) => setFormError(friendlyErrorMessage(err));
    if (form.id) {
      updateCategory.mutate({ id: form.id, name }, { onSuccess, onError });
    } else {
      createCategory.mutate(name, { onSuccess, onError });
    }
  };

  const confirmDelete = (category: InventoryCategory) => {
    setError(null);
    Alert.alert(
      'Delete category',
      `Delete "${category.name}"? Only empty categories can be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete category',
          style: 'destructive',
          onPress: () => {
            deleteCategory.mutate(category.id, {
              onSuccess: () => setNotice('Category deleted.'),
              onError: (err) => setError(friendlyErrorMessage(err)),
            });
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="Categories"
        subtitle="Group items for filtering. Categories with items cannot be deleted."
        onBack={back}
      />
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

        <View className="mx-4 mb-3">
          <PrimaryButton
            label="Add category"
            icon="plus"
            onPress={() => {
              setFormError(null);
              setForm({ id: null, name: '' });
            }}
          />
        </View>

        {query.isLoading ? (
          <CenteredLoader label="Loading categories…" />
        ) : query.isError ? (
          <ErrorState
            title="Couldn't load categories"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : categories.length === 0 ? (
          <EmptyState
            icon="folder"
            title="No categories yet"
            subtitle="Add one to group items for filtering."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {categories.map((category) => (
              <View
                key={category.id}
                style={{
                  marginHorizontal: 16,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: '#FFFFFF',
                  padding: 14,
                }}
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-[15px] font-semibold text-gray-900">
                      {category.name}
                    </Text>
                    <Text className="text-xs text-gray-500 mt-0.5">
                      {category._count?.items ?? 0} item
                      {(category._count?.items ?? 0) === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <View className="flex-row" style={{ gap: 8 }}>
                    <Pressable
                      onPress={() => {
                        setFormError(null);
                        setForm({ id: category.id, name: category.name });
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => ({
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#E5E7EB',
                        backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                      })}
                    >
                      <Feather name="edit-2" size={12} color="#374151" />
                      <Text className="text-xs font-semibold text-gray-700">
                        Rename
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={(category._count?.items ?? 0) > 0}
                      onPress={() => confirmDelete(category)}
                      accessibilityRole="button"
                      accessibilityState={{
                        disabled: (category._count?.items ?? 0) > 0,
                      }}
                      style={({ pressed }) => ({
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#FECACA',
                        backgroundColor: pressed ? '#FEE2E2' : '#FEF2F2',
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        opacity: (category._count?.items ?? 0) > 0 ? 0.4 : 1,
                      })}
                    >
                      <Feather name="trash-2" size={12} color="#B91C1C" />
                      <Text className="text-xs font-semibold text-red-700">
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {form ? (
        <BottomSheet
          title={form.id ? 'Rename category' : 'Add category'}
          onClose={() => {
            if (!saving) setForm(null);
          }}
        >
          {formError ? (
            <View className="mb-3">
              <Banner tone="danger" title="Couldn't save category">
                {formError}
              </Banner>
            </View>
          ) : null}
          <Field
            label="Name"
            value={form.name}
            onChangeText={(name) => setForm({ ...form, name })}
            editable={!saving}
            placeholder="Lab supplies"
          />
          <PrimaryButton
            label={form.id ? 'Save changes' : 'Add category'}
            onPress={submitForm}
            loading={saving}
            disabled={saving}
          />
        </BottomSheet>
      ) : null}
    </SafeAreaView>
  );
}
