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
  useCreateInventoryLocation,
  useInventoryItems,
  useMoveInventoryFromLocation,
  usePlaceInventoryInLocation,
  useSendInventoryBackFromLocation,
  useSetInventoryLocationInCharge,
  useUpdateInventoryLocation,
  useWriteOffInventoryFromLocation,
} from '@/src/hooks/useInventory';
import { useGetTeachers } from '@/src/hooks/useUsers';
import { useAuth } from '@/src/hooks/useAuth';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { newRequestId, parsePositiveInt } from '@/src/libs/inventory';
import type {
  InventoryLocation,
  InventoryLocationType,
} from '@/src/types/inventory';

const LOCATION_TYPES: InventoryLocationType[] = [
  'Classroom',
  'Lab',
  'Office',
  'Other',
];

const Chip = ({
  label,
  active,
  disabled,
  onPress,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ selected: active, disabled: !!disabled }}
    style={({ pressed }) => ({
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: active ? '#2563EB' : '#E5E7EB',
      backgroundColor: active ? '#2563EB' : pressed ? '#E5E7EB' : '#FFFFFF',
      paddingHorizontal: 12,
      paddingVertical: 7,
      opacity: disabled ? 0.4 : 1,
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

export const InventoryLocationFormSheet = ({
  location,
  onClose,
  onSaved,
}: {
  location?: InventoryLocation | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) => {
  const createLocation = useCreateInventoryLocation();
  const updateLocation = useUpdateInventoryLocation();
  const setInCharge = useSetInventoryLocationInCharge();
  const { role } = useAuth();
  const isAdmin = role === 'Admin';
  const teachersQuery = useGetTeachers();
  const teachers = teachersQuery.data ?? [];
  const [name, setName] = useState(location?.name ?? '');
  const [type, setType] = useState<InventoryLocationType>(
    location?.type ?? 'Lab',
  );
  const [inChargeId, setInChargeId] = useState<string | null>(
    location?.inCharge?.id ?? null,
  );
  // If the room is created but assigning its in-charge fails, the retry must
  // reuse the created room rather than trying to create the same name again.
  const [createdLocationId, setCreatedLocationId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const saving =
    createLocation.isPending ||
    updateLocation.isPending ||
    setInCharge.isPending;

  const submit = async () => {
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Room name is required.');
      return;
    }
    try {
      let locationId = location?.id ?? createdLocationId ?? undefined;
      if (location) {
        await updateLocation.mutateAsync({ id: location.id, name: trimmed });
      } else if (createdLocationId) {
        await updateLocation.mutateAsync({
          id: createdLocationId,
          name: trimmed,
        });
      } else {
        const created = await createLocation.mutateAsync({
          name: trimmed,
          type,
        });
        locationId = created.id;
        setCreatedLocationId(created.id);
      }
      if (isAdmin && locationId) {
        const nextInCharge = inChargeId ?? null;
        if (nextInCharge !== (location?.inCharge?.id ?? null)) {
          await setInCharge.mutateAsync({
            id: locationId,
            inChargeId: nextInCharge,
          });
        }
      }
      onSaved(location || createdLocationId ? 'Room updated.' : 'Room added.');
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    }
  };

  return (
    <BottomSheet
      title={location ? 'Edit room' : 'Add room'}
      subtitle="Rooms and labs hold issued returnable items."
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't save this room">
            {error}
          </Banner>
        </View>
      ) : null}
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        editable={!saving}
        placeholder="Physics Lab"
      />
      {!location ? (
        <>
          <FieldLabel>Type</FieldLabel>
          <View className="flex-row flex-wrap mb-4" style={{ gap: 8 }}>
            {LOCATION_TYPES.map((option) => (
              <Chip
                key={option}
                label={option}
                active={type === option}
                disabled={saving}
                onPress={() => setType(option)}
              />
            ))}
          </View>
        </>
      ) : null}
      {isAdmin ? (
        <>
          <FieldLabel>Lab in-charge</FieldLabel>
          {teachersQuery.isLoading ? (
            <Text className="text-xs text-gray-400 mb-3">
              Loading teachers…
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
            >
              <Chip
                label="Unassigned"
                active={inChargeId === null}
                disabled={saving}
                onPress={() => setInChargeId(null)}
              />
              {teachers.map((teacher) => (
                <Chip
                  key={teacher.id}
                  label={teacher.name}
                  active={inChargeId === teacher.id}
                  disabled={saving}
                  onPress={() => setInChargeId(teacher.id)}
                />
              ))}
            </ScrollView>
          )}
        </>
      ) : null}
      <PrimaryButton
        label={location ? 'Save room' : 'Add room'}
        onPress={submit}
        loading={saving}
        disabled={saving}
      />
    </BottomSheet>
  );
};

export type RoomActionMode = 'place' | 'send-back' | 'move' | 'write-off';

export type RoomActionItem = {
  id: string;
  name: string;
  unit: string;
};

export const InventoryRoomActionSheet = ({
  mode,
  location,
  item: fixedItem,
  destinations,
  onClose,
  onSuccess,
}: {
  mode: RoomActionMode;
  location: InventoryLocation;
  item?: RoomActionItem;
  destinations: InventoryLocation[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}) => {
  const [requestId] = useState(() => newRequestId());
  const [itemId, setItemId] = useState(fixedItem?.id ?? '');
  const [quantity, setQuantity] = useState(
    mode === 'send-back' || mode === 'move' || mode === 'write-off' ? '1' : '',
  );
  const [note, setNote] = useState('');
  const [toLocationId, setToLocationId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const itemsQuery = useInventoryItems(
    { active: true, page: 1, pageSize: 100 },
    mode === 'place',
  );
  const placeableItems = (itemsQuery.data?.items ?? []).filter(
    (entry) => entry.isReturnable,
  );
  const selectedItem =
    fixedItem ??
    placeableItems
      .filter((entry) => entry.id === itemId)
      .map((entry) => ({ id: entry.id, name: entry.name, unit: entry.unit }))[0];

  const place = usePlaceInventoryInLocation();
  const sendBack = useSendInventoryBackFromLocation();
  const move = useMoveInventoryFromLocation();
  const writeOff = useWriteOffInventoryFromLocation();
  const saving =
    place.isPending ||
    sendBack.isPending ||
    move.isPending ||
    writeOff.isPending;

  const destinationsFiltered = destinations.filter(
    (entry) => entry.isActive && entry.id !== location.id,
  );

  const submit = () => {
    setError(null);
    if (!selectedItem) {
      setError('Choose an item to place in this room.');
      return;
    }
    const parsedQuantity = parsePositiveInt(quantity);
    if (parsedQuantity === null) {
      setError('Quantity must be a whole number, at least 1.');
      return;
    }
    const trimmedNote = note.trim();
    if (mode === 'write-off' && !trimmedNote) {
      setError('A reason is required to write off room stock.');
      return;
    }
    if (mode === 'move' && !toLocationId) {
      setError('Choose a destination room.');
      return;
    }
    const common = {
      itemId: selectedItem.id,
      quantity: parsedQuantity,
      ...(trimmedNote ? { note: trimmedNote } : {}),
      requestId,
    };
    const onSuccessHandler = () => {
      const unit = selectedItem.unit;
      if (mode === 'place') {
        onSuccess(
          `Placed ${parsedQuantity} ${unit} of ${selectedItem.name} in ${location.name}.`,
        );
      } else if (mode === 'send-back') {
        onSuccess(
          `Sent ${parsedQuantity} ${unit} of ${selectedItem.name} back to the store.`,
        );
      } else if (mode === 'move') {
        const dest = destinations.find((entry) => entry.id === toLocationId);
        onSuccess(
          `Moved ${parsedQuantity} ${unit} of ${selectedItem.name} to ${dest?.name ?? 'the destination'}.`,
        );
      } else {
        onSuccess(
          `Wrote off ${parsedQuantity} ${unit} of ${selectedItem.name} from ${location.name}.`,
        );
      }
      onClose();
    };
    const onError = (err: unknown) => setError(friendlyErrorMessage(err));

    if (mode === 'place') {
      place.mutate(
        { locationId: location.id, body: common },
        { onSuccess: onSuccessHandler, onError },
      );
    } else if (mode === 'send-back') {
      sendBack.mutate(
        { locationId: location.id, body: common },
        { onSuccess: onSuccessHandler, onError },
      );
    } else if (mode === 'move') {
      move.mutate(
        {
          locationId: location.id,
          body: { ...common, toLocationId },
        },
        { onSuccess: onSuccessHandler, onError },
      );
    } else {
      writeOff.mutate(
        {
          locationId: location.id,
          body: { ...common, note: trimmedNote },
        },
        { onSuccess: onSuccessHandler, onError },
      );
    }
  };

  const title =
    mode === 'place'
      ? `Place item in ${location.name}`
      : mode === 'send-back'
        ? 'Send back to store'
        : mode === 'move'
          ? 'Move to another room'
          : 'Write off broken or lost stock';

  return (
    <BottomSheet
      title={title}
      subtitle={
        fixedItem
          ? `${fixedItem.name} · ${location.name}`
          : `Into ${location.name}`
      }
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      {error ? (
        <View className="mb-3">
          <Banner tone="danger" title="Couldn't complete this room action">
            {error}
          </Banner>
        </View>
      ) : null}

      {mode === 'place' ? (
        <>
          <FieldLabel>Returnable item</FieldLabel>
          {itemsQuery.isLoading ? (
            <Text className="text-xs text-gray-400 mb-3">
              Loading items…
            </Text>
          ) : placeableItems.length === 0 ? (
            <Text className="text-xs text-gray-400 mb-3">
              No active returnable items exist yet.
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
            >
              {placeableItems.map((entry) => (
                <Chip
                  key={entry.id}
                  label={`${entry.name} (${entry.quantity} ${entry.unit})`}
                  active={itemId === entry.id}
                  disabled={saving}
                  onPress={() => setItemId(entry.id)}
                />
              ))}
            </ScrollView>
          )}
        </>
      ) : null}

      {mode === 'move' ? (
        <>
          <FieldLabel>Destination room</FieldLabel>
          {destinationsFiltered.length === 0 ? (
            <Text className="text-xs text-gray-400 mb-3">
              No other active room exists.
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
            >
              {destinationsFiltered.map((entry) => (
                <Chip
                  key={entry.id}
                  label={entry.name}
                  active={toLocationId === entry.id}
                  disabled={saving}
                  onPress={() => setToLocationId(entry.id)}
                />
              ))}
            </ScrollView>
          )}
        </>
      ) : null}

      <Field
        label={`Quantity (${selectedItem?.unit ?? 'units'})`}
        value={quantity}
        onChangeText={setQuantity}
        editable={!saving}
        keyboardType="number-pad"
      />
      <Field
        label={mode === 'write-off' ? 'Reason' : 'Note (optional)'}
        value={note}
        onChangeText={setNote}
        editable={!saving}
        placeholder={mode === 'write-off' ? 'Broken beyond repair' : undefined}
        multiline
      />
      <PrimaryButton
        label={
          mode === 'place'
            ? 'Place item'
            : mode === 'send-back'
              ? 'Send back'
              : mode === 'move'
                ? 'Move item'
                : 'Write off'
        }
        tone={mode === 'write-off' ? 'red' : undefined}
        onPress={submit}
        loading={saving}
        disabled={saving}
      />
    </BottomSheet>
  );
};
