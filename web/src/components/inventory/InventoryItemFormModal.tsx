import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import {
  Banner,
  Button,
  FieldLabel,
  Input,
  Select,
} from '@/components/ui/Primitives';
import {
  useCreateInventoryItem,
  useUpdateInventoryItem,
} from '@/hooks/useInventory';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { parseNonNegativeInt } from '@/lib/inventory';
import type {
  InventoryCategory,
  InventoryItem,
} from '@/types/inventory';

export const InventoryItemFormModal = ({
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
  const [isReturnable, setIsReturnable] = useState(
    item?.isReturnable ? 'true' : 'false',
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
      isReturnable: isReturnable === 'true',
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
    <Modal
      open
      onClose={() => !saving && onClose()}
      title={item ? 'Edit item' : 'Add item'}
      subtitle="Stock quantity changes only through purchase, issue, return, write-off or adjustment."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={submit}>
            {item ? 'Save changes' : 'Add item'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't save this item">
            {error}
          </Banner>
        ) : null}
        <div>
          <FieldLabel htmlFor="inventory-item-name">Name</FieldLabel>
          <Input
            id="inventory-item-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={saving}
            placeholder="Whiteboard marker"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="inventory-item-unit">Unit</FieldLabel>
            <Input
              id="inventory-item-unit"
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              disabled={saving}
              placeholder="piece"
            />
          </div>
          <div>
            <FieldLabel htmlFor="inventory-item-category">Category</FieldLabel>
            <Select
              id="inventory-item-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              disabled={saving}
            >
              <option value="">Uncategorised</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="inventory-item-reorder">
              Reorder level
            </FieldLabel>
            <Input
              id="inventory-item-reorder"
              inputMode="numeric"
              value={reorderLevel}
              onChange={(event) => setReorderLevel(event.target.value)}
              disabled={saving}
            />
          </div>
          <div>
            <FieldLabel htmlFor="inventory-item-returnable">Returnable</FieldLabel>
            <Select
              id="inventory-item-returnable"
              value={isReturnable}
              onChange={(event) => setIsReturnable(event.target.value)}
              disabled={saving}
            >
              <option value="false">No — issued units are consumed</option>
              <option value="true">Yes — issued units can be returned</option>
            </Select>
          </div>
        </div>
        <div>
          <FieldLabel htmlFor="inventory-item-location">Location</FieldLabel>
          <Input
            id="inventory-item-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            disabled={saving}
            placeholder="Store room shelf B"
          />
        </div>
      </div>
    </Modal>
  );
};
