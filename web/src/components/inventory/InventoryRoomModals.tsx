import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import {
  Banner,
  Button,
  FieldLabel,
  Input,
  Select,
  Textarea,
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
} from '@/hooks/useInventory';
import { useGetTeachers } from '@/hooks/useUsers';
import { useAuth } from '@/hooks/useAuth';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { newRequestId, parsePositiveInt } from '@/lib/inventory';
import type {
  InventoryLocation,
  InventoryLocationType,
} from '@/types/inventory';

const LOCATION_TYPES: InventoryLocationType[] = [
  'Classroom',
  'Lab',
  'Office',
  'Other',
];

export const InventoryLocationFormModal = ({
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
  const [inChargeId, setInChargeId] = useState(location?.inCharge?.id ?? '');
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
        const nextInCharge = inChargeId || null;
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
    <Modal
      open
      onClose={() => !saving && onClose()}
      title={location ? 'Edit room' : 'Add room'}
      subtitle="Rooms and labs hold issued returnable items."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={submit}>
            {location ? 'Save room' : 'Add room'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't save this room">
            {error}
          </Banner>
        ) : null}
        <div>
          <FieldLabel htmlFor="inventory-room-name">Name</FieldLabel>
          <Input
            id="inventory-room-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={saving}
            placeholder="Physics Lab"
          />
        </div>
        {!location ? (
          <div>
            <FieldLabel htmlFor="inventory-room-type">Type</FieldLabel>
            <Select
              id="inventory-room-type"
              value={type}
              onChange={(event) =>
                setType(event.target.value as InventoryLocationType)
              }
              disabled={saving}
            >
              {LOCATION_TYPES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        {isAdmin ? (
          <div>
            <FieldLabel htmlFor="inventory-room-in-charge">
              Lab in-charge
            </FieldLabel>
            <Select
              id="inventory-room-in-charge"
              value={inChargeId}
              onChange={(event) => setInChargeId(event.target.value)}
              disabled={saving || teachersQuery.isLoading}
            >
              <option value="">No in-charge</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              Only an active teacher can be assigned. Removing the in-charge
              takes effect immediately.
            </p>
          </div>
        ) : null}
      </div>
    </Modal>
  );
};

export type RoomActionMode = 'place' | 'send-back' | 'move' | 'write-off';

export type RoomActionItem = {
  id: string;
  name: string;
  unit: string;
};

export const InventoryRoomActionModal = ({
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
  const [requestId] = useState(newRequestId);
  const [itemId, setItemId] = useState(fixedItem?.id ?? '');
  const [quantity, setQuantity] = useState(
    mode === 'send-back' || mode === 'move' || mode === 'write-off'
      ? '1'
      : '',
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

  const destinationsFiltered = destinations.filter(
    (entry) => entry.isActive && entry.id !== location.id,
  );

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title={title}
      subtitle={
        fixedItem
          ? `${fixedItem.name} · ${location.name}`
          : `Into ${location.name}`
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={submit}>
            {mode === 'place'
              ? 'Place item'
              : mode === 'send-back'
                ? 'Send back'
                : mode === 'move'
                  ? 'Move item'
                  : 'Write off'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't complete this room action">
            {error}
          </Banner>
        ) : null}
        {mode === 'place' ? (
          <div>
            <FieldLabel htmlFor="room-action-item">
              Returnable item
            </FieldLabel>
            <Select
              id="room-action-item"
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
              disabled={saving || itemsQuery.isLoading}
            >
              <option value="">Choose an item</option>
              {placeableItems.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} ({entry.quantity} {entry.unit} spare)
                </option>
              ))}
            </Select>
            {itemsQuery.isError ? (
              <p className="mt-1 text-xs text-destructive">
                Couldn&apos;t load items.
              </p>
            ) : null}
            {!itemsQuery.isLoading &&
            placeableItems.length === 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">
                No active returnable items exist yet.
              </p>
            ) : null}
          </div>
        ) : null}
        {mode === 'move' ? (
          <div>
            <FieldLabel htmlFor="room-action-destination">
              Destination room
            </FieldLabel>
            <Select
              id="room-action-destination"
              value={toLocationId}
              onChange={(event) => setToLocationId(event.target.value)}
              disabled={saving}
            >
              <option value="">Choose a room</option>
              {destinationsFiltered.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} ({entry.type})
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <div>
          <FieldLabel htmlFor="room-action-quantity">
            Quantity ({selectedItem?.unit ?? 'units'})
          </FieldLabel>
          <Input
            id="room-action-quantity"
            inputMode="numeric"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            disabled={saving}
          />
        </div>
        <div>
          <FieldLabel htmlFor="room-action-note">
            {mode === 'write-off' ? 'Reason' : 'Note (optional)'}
          </FieldLabel>
          <Textarea
            id="room-action-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={saving}
            placeholder={
              mode === 'write-off' ? 'Broken beyond repair' : undefined
            }
          />
        </div>
      </div>
    </Modal>
  );
};
