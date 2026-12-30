import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  Banner,
  BottomSheet,
  Field,
  FieldLabel,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  useCreateInventoryItem,
  useUpdateInventoryItem,
} from '@/src/hooks/useInventory';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { parseNonNegativeInt } from '@/src/libs/inventory';
import type {
  InventoryCategory,
  InventoryItem,
} from '@/src/types/inventory';

export const InventoryItemFormSheet = ({
  item,
  categories,
  onClose,
  onSaved,
}: {
  item: InventoryItem | null;
  categories: InventoryCategory[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) => {
  const createItem = useCreateInventoryItem();
  const updateItem = useUpdateInventoryItem();
  const [name, setName] = useState(item?.name ?? '');
  const [unit, setUnit] = useState(item?.unit ?? '');
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? '');
  const [reorderLevel, setReorderLevel] = useState(
    String(item?.reorderLevel ?? 0),
  );
  const [returnable, setReturnable] = useState(
    item?.isReturnable ? 'yes' : 'no',
  );
  const [location, setLocation] = useState(item?.location ?? '');
  const [error, setError] = useState<string | null>(null);
  const saving = createItem.isPending || updateItem.isPending;

  const submit = () => {
    setError(null);
    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();
    if (!trimmedName) {
      setError('Item name is required.');
      return;
    }
    if (!trimmedUnit) {
      setError('Unit is required (for example piece, box or litre).');
      return;
    }
    const parsedReorder = parseNonNegativeInt(reorderLevel);
    if (parsedReorder === null) {
      setError('Reorder level must be a whole number, 0 or more.');
      return;
    }
    const common = {
      name: trimmedName,
      unit: trimmedUnit,
      reorderLevel: parsedReorder,
      isReturnable: returnable === 'yes',
      location: location.trim(),
    };
    const onSuccess = () => {
      onSaved(item ? 'Item updated.' : 'Item created.');
      onClose();
    };
    const onError = (err: unknown) => setError(friendlyErrorMessage(err));

    if (item) {
      updateItem.mutate(
        {
          id: item.id,
          body: {
            ...common,
            categoryId: categoryId || null,
            location: location.trim() || null,
          },
        },
        { onSuccess, onError },
      );
    } else {
      createItem.mutate(
        {
          ...common,
          ...(categoryId ? { categoryId } : {}),
        },
        { onSuccess, onError },
      );
    }
  };

  return (
    <BottomSheet
      title={item ? 'Edit item' : 'Add item'}
      subtitle="Quantity changes only through stock transactions."
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't save this item">
            {error}
          </Banner>
        </View>
      ) : null}
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        editable={!saving}
        placeholder="Whiteboard marker"
      />
      <Field
        label="Unit"
        value={unit}
        onChangeText={setUnit}
        editable={!saving}
        placeholder="piece"
      />
      <Field
        label="Reorder level"
        value={reorderLevel}
        onChangeText={setReorderLevel}
        editable={!saving}
        keyboardType="number-pad"
      />
      <Field
        label="Location (optional)"
        value={location}
        onChangeText={setLocation}
        editable={!saving}
        placeholder="Store room shelf B"
      />

      <FieldLabel>Category</FieldLabel>
      <View className="flex-row flex-wrap mb-4" style={{ gap: 8 }}>
        {[
          { id: '', name: 'Uncategorised' },
          ...categories.map((category) => ({
            id: category.id,
            name: category.name,
          })),
        ].map((option) => {
          const active = categoryId === option.id;
          return (
            <Pressable
              key={option.id || 'none'}
              disabled={saving}
              onPress={() => setCategoryId(option.id)}
              style={({ pressed }) => ({
                borderRadius: 9999,
                borderWidth: 1,
                borderColor: active ? '#2563EB' : '#E5E7EB',
                backgroundColor: active
                  ? '#2563EB'
                  : pressed
                    ? '#E5E7EB'
                    : '#FFFFFF',
                paddingHorizontal: 12,
                paddingVertical: 7,
              })}
            >
              <Text
                className="text-xs font-semibold"
                style={{ color: active ? '#FFFFFF' : '#374151' }}
              >
                {option.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FieldLabel>Returnable</FieldLabel>
      <View className="flex-row mb-4" style={{ gap: 8 }}>
        {[
          { value: 'no', label: 'No — consumed on issue' },
          { value: 'yes', label: 'Yes — can be returned' },
        ].map((option) => {
          const active = returnable === option.value;
          return (
            <Pressable
              key={option.value}
              disabled={saving}
              onPress={() => setReturnable(option.value)}
              style={({ pressed }) => ({
                flex: 1,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: active ? '#2563EB' : '#E5E7EB',
                backgroundColor: active
                  ? '#EFF6FF'
                  : pressed
                    ? '#E5E7EB'
                    : '#FFFFFF',
                padding: 10,
              })}
            >
              <Text
                className="text-xs font-semibold"
                style={{ color: active ? '#1D4ED8' : '#374151' }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <PrimaryButton
        label={item ? 'Save changes' : 'Add item'}
        onPress={submit}
        loading={saving}
        disabled={saving}
      />
    </BottomSheet>
  );
};
