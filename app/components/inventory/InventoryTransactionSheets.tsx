import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  Banner,
  BottomSheet,
  Field,
  FieldLabel,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  useAdjustInventory,
  useInventoryLocations,
  useInventoryStaff,
  useIssueInventory,
  usePurchaseInventory,
  useReturnInventory,
  useWriteOffInventory,
} from '@/src/hooks/useInventory';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  newRequestId,
  parseNonNegativeInt,
  parsePositiveInt,
  parseSignedNonZeroInt,
} from '@/src/libs/inventory';
import type {
  InventoryItem,
  InventoryTransaction,
} from '@/src/types/inventory';

/**
 * Every sheet below holds one requestId for its whole mounted lifetime.
 * Sheets mount when the form opens and unmount when it closes, so a retry
 * reuses the id while the next form open gets a fresh one. Never generate the
 * id inside submit.
 */

export const PurchaseSheet = ({
  item,
  onClose,
  onSuccess,
}: {
  item: InventoryItem;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  const [requestId] = useState(() => newRequestId());
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mutation = usePurchaseInventory();

  const submit = () => {
    setError(null);
    const parsedQuantity = parsePositiveInt(quantity);
    if (parsedQuantity === null) {
      setError('Quantity must be a whole number, at least 1.');
      return;
    }
    let parsedCost: number | undefined;
    if (unitCost.trim()) {
      const cost = parseNonNegativeInt(unitCost);
      if (cost === null) {
        setError('Unit cost must be whole rupees, 0 or more.');
        return;
      }
      parsedCost = cost;
    }
    mutation.mutate(
      {
        itemId: item.id,
        quantity: parsedQuantity,
        ...(parsedCost !== undefined ? { unitCost: parsedCost } : {}),
        ...(vendorName.trim() ? { vendorName: vendorName.trim() } : {}),
        ...(billNumber.trim() ? { billNumber: billNumber.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        requestId,
      },
      {
        onSuccess: () => {
          onSuccess(
            `Purchased ${parsedQuantity} ${item.unit} of ${item.name}.`,
          );
          onClose();
        },
        onError: (err) => setError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <BottomSheet
      title="Record purchase"
      subtitle={item.name}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't record this purchase">
            {error}
          </Banner>
        </View>
      ) : null}
      <Field
        label={`Quantity (${item.unit})`}
        value={quantity}
        onChangeText={setQuantity}
        editable={!mutation.isPending}
        keyboardType="number-pad"
      />
      <Field
        label="Unit cost (₹, optional)"
        value={unitCost}
        onChangeText={setUnitCost}
        editable={!mutation.isPending}
        keyboardType="number-pad"
      />
      <Field
        label="Vendor (optional)"
        value={vendorName}
        onChangeText={setVendorName}
        editable={!mutation.isPending}
      />
      <Field
        label="Bill number (optional)"
        value={billNumber}
        onChangeText={setBillNumber}
        editable={!mutation.isPending}
      />
      <Field
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        editable={!mutation.isPending}
        multiline
      />
      <PrimaryButton
        label="Record purchase"
        onPress={submit}
        loading={mutation.isPending}
        disabled={mutation.isPending}
      />
    </BottomSheet>
  );
};

export const IssueSheet = ({
  item,
  onClose,
  onSuccess,
}: {
  item: InventoryItem;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  const [requestId] = useState(() => newRequestId());
  const [quantity, setQuantity] = useState('');
  const [issuedToId, setIssuedToId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mutation = useIssueInventory();
  const staffQuery = useInventoryStaff();
  const staff = staffQuery.data ?? [];
  const locationsQuery = useInventoryLocations();
  const locations = (locationsQuery.data ?? []).filter(
    (location) => location.isActive,
  );

  const submit = () => {
    setError(null);
    const parsedQuantity = parsePositiveInt(quantity);
    if (parsedQuantity === null) {
      setError('Quantity must be a whole number, at least 1.');
      return;
    }
    if (!issuedToId && !locationId) {
      setError('Choose an active teacher/admin or a room/lab.');
      return;
    }
    mutation.mutate(
      {
        itemId: item.id,
        quantity: parsedQuantity,
        ...(issuedToId ? { issuedToId } : {}),
        ...(locationId ? { locationId } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        requestId,
      },
      {
        onSuccess: () => {
          onSuccess(`Issued ${parsedQuantity} ${item.unit} of ${item.name}.`);
          onClose();
        },
        onError: (err) => setError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <BottomSheet
      title="Issue stock"
      subtitle={`${item.name} · ${item.quantity} ${item.unit} available`}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't issue this stock">
            {error}
          </Banner>
        </View>
      ) : null}
      <Field
        label={`Quantity (${item.unit})`}
        value={quantity}
        onChangeText={setQuantity}
        editable={!mutation.isPending}
        keyboardType="number-pad"
      />

      <FieldLabel>Issued to staff (optional)</FieldLabel>
      {staffQuery.isLoading ? (
        <Text className="text-xs text-gray-400 mb-3">Loading staff…</Text>
      ) : staffQuery.isError ? (
        <Text className="text-xs text-red-600 mb-3">
          Couldn&apos;t load staff; you can still choose a room below.
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
        >
          {[{ id: '', name: 'No specific staff' }, ...staff].map((person) => {
            const active = issuedToId === person.id;
            return (
              <Pressable
                key={person.id || 'none'}
                disabled={mutation.isPending}
                onPress={() => setIssuedToId(person.id)}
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
                  {person.name ?? 'Unnamed staff'}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {item.isReturnable ? (
        <>
          <FieldLabel>Or place in a room / lab</FieldLabel>
          {locationsQuery.isLoading ? (
            <Text className="text-xs text-gray-400 mb-3">
              Loading rooms…
            </Text>
          ) : locationsQuery.isError ? (
            <Text className="text-xs text-red-600 mb-3">
              Couldn&apos;t load rooms.
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
            >
              {[{ id: '', name: 'No room' }, ...locations].map((room) => {
                const active = locationId === room.id;
                return (
                  <Pressable
                    key={room.id || 'none'}
                    disabled={mutation.isPending}
                    onPress={() => setLocationId(room.id)}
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
                      {room.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          <Text className="text-[11px] text-gray-400 mb-3">
            Issuing to a room tracks it there until returned, moved or written
            off.
          </Text>
        </>
      ) : (
        <Text className="text-[11px] text-gray-400 mb-3">
          Consumable items can only be issued to a staff member.
        </Text>
      )}
      <Field
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        editable={!mutation.isPending}
        multiline
      />
      <PrimaryButton
        label="Issue stock"
        onPress={submit}
        loading={mutation.isPending}
        disabled={mutation.isPending}
      />
    </BottomSheet>
  );
};

export const ReturnSheet = ({
  issue,
  onClose,
  onSuccess,
}: {
  issue: InventoryTransaction;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  const [requestId] = useState(() => newRequestId());
  const remaining =
    issue.remainingQuantity ?? -issue.delta - issue.returnedQuantity;
  const [quantity, setQuantity] = useState(String(Math.max(remaining, 1)));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mutation = useReturnInventory();

  const submit = () => {
    setError(null);
    const parsedQuantity = parsePositiveInt(quantity);
    if (parsedQuantity === null) {
      setError('Quantity must be a whole number, at least 1.');
      return;
    }
    if (parsedQuantity > remaining) {
      setError(`Only ${remaining} remain to be returned.`);
      return;
    }
    mutation.mutate(
      {
        issueId: issue.id,
        quantity: parsedQuantity,
        ...(note.trim() ? { note: note.trim() } : {}),
        requestId,
      },
      {
        onSuccess: () => {
          onSuccess(
            `Returned ${parsedQuantity} ${issue.item.unit} of ${issue.item.name}.`,
          );
          onClose();
        },
        onError: (err) => setError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <BottomSheet
      title="Return issued stock"
      subtitle={`${issue.item.name} · ${remaining} ${issue.item.unit} outstanding`}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't record this return">
            {error}
          </Banner>
        </View>
      ) : null}
      <Field
        label={`Quantity (${issue.item.unit})`}
        value={quantity}
        onChangeText={setQuantity}
        editable={!mutation.isPending}
        keyboardType="number-pad"
      />
      <Field
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        editable={!mutation.isPending}
        multiline
      />
      <PrimaryButton
        label="Record return"
        onPress={submit}
        loading={mutation.isPending}
        disabled={mutation.isPending}
      />
    </BottomSheet>
  );
};

export const WriteOffSheet = ({
  item,
  onClose,
  onSuccess,
}: {
  item: InventoryItem;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  const [requestId] = useState(() => newRequestId());
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mutation = useWriteOffInventory();

  const submit = () => {
    setError(null);
    const parsedQuantity = parsePositiveInt(quantity);
    if (parsedQuantity === null) {
      setError('Quantity must be a whole number, at least 1.');
      return;
    }
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setError('A reason is required to write off stock.');
      return;
    }
    mutation.mutate(
      {
        itemId: item.id,
        quantity: parsedQuantity,
        note: trimmedNote,
        requestId,
      },
      {
        onSuccess: () => {
          onSuccess(
            `Wrote off ${parsedQuantity} ${item.unit} of ${item.name}.`,
          );
          onClose();
        },
        onError: (err) => setError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <BottomSheet
      title="Write off stock"
      subtitle={`${item.name} · ${item.quantity} ${item.unit} available`}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't write off this stock">
            {error}
          </Banner>
        </View>
      ) : null}
      <Field
        label={`Quantity (${item.unit})`}
        value={quantity}
        onChangeText={setQuantity}
        editable={!mutation.isPending}
        keyboardType="number-pad"
      />
      <Field
        label="Reason"
        value={note}
        onChangeText={setNote}
        editable={!mutation.isPending}
        placeholder="Broken beyond repair"
        multiline
      />
      <PrimaryButton
        label="Write off"
        tone="red"
        onPress={submit}
        loading={mutation.isPending}
        disabled={mutation.isPending}
      />
    </BottomSheet>
  );
};

export const AdjustSheet = ({
  item,
  onClose,
  onSuccess,
}: {
  item: InventoryItem;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  const [requestId] = useState(() => newRequestId());
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mutation = useAdjustInventory();

  const submit = () => {
    setError(null);
    const parsedQuantity = parseSignedNonZeroInt(quantity);
    if (parsedQuantity === null) {
      setError(
        'Enter a non-zero whole number, e.g. 10 for opening stock or -2 for shrinkage.',
      );
      return;
    }
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setError('A note is required for an adjustment.');
      return;
    }
    mutation.mutate(
      {
        itemId: item.id,
        quantity: parsedQuantity,
        note: trimmedNote,
        requestId,
      },
      {
        onSuccess: () => {
          onSuccess(
            `Adjusted ${item.name} by ${parsedQuantity > 0 ? '+' : ''}${parsedQuantity} ${item.unit}.`,
          );
          onClose();
        },
        onError: (err) => setError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <BottomSheet
      title="Adjust stock"
      subtitle={`${item.name} · current ${item.quantity} ${item.unit}`}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't record this adjustment">
            {error}
          </Banner>
        </View>
      ) : null}
      <Field
        label={`Signed quantity (${item.unit})`}
        value={quantity}
        onChangeText={setQuantity}
        editable={!mutation.isPending}
        placeholder="Positive adds, negative removes"
        keyboardType="numbers-and-punctuation"
      />
      <Field
        label="Reason / note"
        value={note}
        onChangeText={setNote}
        editable={!mutation.isPending}
        placeholder="Opening stock"
        multiline
      />
      <PrimaryButton
        label="Record adjustment"
        onPress={submit}
        loading={mutation.isPending}
        disabled={mutation.isPending}
      />
    </BottomSheet>
  );
};
