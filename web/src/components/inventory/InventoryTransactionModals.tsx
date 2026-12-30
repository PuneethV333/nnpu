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
  useAdjustInventory,
  useInventoryLocations,
  useInventoryStaff,
  useIssueInventory,
  usePurchaseInventory,
  useReturnInventory,
  useWriteOffInventory,
} from '@/hooks/useInventory';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  newRequestId,
  parseNonNegativeInt,
  parsePositiveInt,
  parseSignedNonZeroInt,
} from '@/lib/inventory';
import type {
  InventoryItem,
  InventoryTransaction,
} from '@/types/inventory';

type SuccessHandler = (message: string) => void;

const ModalActions = ({
  saving,
  onClose,
  onSubmit,
  label,
}: {
  saving: boolean;
  onClose: () => void;
  onSubmit: () => void;
  label: string;
}) => (
  <div className="flex justify-end gap-2">
    <Button variant="secondary" onClick={onClose} disabled={saving}>
      Cancel
    </Button>
    <Button loading={saving} onClick={onSubmit}>
      {label}
    </Button>
  </div>
);

export const PurchaseModal = ({
  item,
  onClose,
  onSuccess,
}: {
  item: InventoryItem;
  onClose: () => void;
  onSuccess: SuccessHandler;
}) => {
  // One id for this form session: retries reuse it, the next open generates a
  // new one because this component mounts fresh.
  const [requestId] = useState(newRequestId);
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
          onSuccess(`Purchased ${parsedQuantity} ${item.unit} of ${item.name}.`);
          onClose();
        },
        onError: (err) => setError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <Modal
      open
      onClose={() => !mutation.isPending && onClose()}
      title="Record purchase"
      subtitle={item.name}
      footer={
        <ModalActions
          saving={mutation.isPending}
          onClose={onClose}
          onSubmit={submit}
          label="Record purchase"
        />
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't record this purchase">
            {error}
          </Banner>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="purchase-quantity">
              Quantity ({item.unit})
            </FieldLabel>
            <Input
              id="purchase-quantity"
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              disabled={mutation.isPending}
            />
          </div>
          <div>
            <FieldLabel htmlFor="purchase-unit-cost">
              Unit cost (₹, optional)
            </FieldLabel>
            <Input
              id="purchase-unit-cost"
              inputMode="numeric"
              value={unitCost}
              onChange={(event) => setUnitCost(event.target.value)}
              disabled={mutation.isPending}
            />
          </div>
          <div>
            <FieldLabel htmlFor="purchase-vendor">Vendor</FieldLabel>
            <Input
              id="purchase-vendor"
              value={vendorName}
              onChange={(event) => setVendorName(event.target.value)}
              disabled={mutation.isPending}
            />
          </div>
          <div>
            <FieldLabel htmlFor="purchase-bill">Bill number</FieldLabel>
            <Input
              id="purchase-bill"
              value={billNumber}
              onChange={(event) => setBillNumber(event.target.value)}
              disabled={mutation.isPending}
            />
          </div>
        </div>
        <div>
          <FieldLabel htmlFor="purchase-note">Note</FieldLabel>
          <Textarea
            id="purchase-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={mutation.isPending}
          />
        </div>
      </div>
    </Modal>
  );
};

export const IssueModal = ({
  item,
  onClose,
  onSuccess,
}: {
  item: InventoryItem;
  onClose: () => void;
  onSuccess: SuccessHandler;
}) => {
  const [requestId] = useState(newRequestId);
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
    <Modal
      open
      onClose={() => !mutation.isPending && onClose()}
      title="Issue stock"
      subtitle={`${item.name} · available ${item.quantity} ${item.unit}`}
      footer={
        <ModalActions
          saving={mutation.isPending}
          onClose={onClose}
          onSubmit={submit}
          label="Issue stock"
        />
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't issue this stock">
            {error}
          </Banner>
        ) : null}
        <div>
          <FieldLabel htmlFor="issue-quantity">Quantity ({item.unit})</FieldLabel>
          <Input
            id="issue-quantity"
            inputMode="numeric"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            disabled={mutation.isPending}
          />
        </div>
        <div>
          <FieldLabel htmlFor="issue-staff">
            Issued to staff (optional)
          </FieldLabel>
          <Select
            id="issue-staff"
            value={issuedToId}
            onChange={(event) => setIssuedToId(event.target.value)}
            disabled={mutation.isPending || staffQuery.isLoading}
          >
            <option value="">No specific staff member</option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name ?? 'Unnamed staff'}
              </option>
            ))}
          </Select>
          {staffQuery.isError ? (
            <p className="mt-1 text-xs text-destructive">
              Couldn&apos;t load staff; you can still choose a room below.
            </p>
          ) : null}
        </div>
        {item.isReturnable ? (
          <div>
            <FieldLabel htmlFor="issue-room">
              Or place in a room / lab
            </FieldLabel>
            <Select
              id="issue-room"
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
              disabled={mutation.isPending || locationsQuery.isLoading}
            >
              <option value="">No room</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name} ({location.type})
                </option>
              ))}
            </Select>
            {locationsQuery.isError ? (
              <p className="mt-1 text-xs text-destructive">
                Couldn&apos;t load rooms.
              </p>
            ) : null}
            <p className="mt-1 text-[11px] text-muted-foreground">
              Issuing to a room tracks it there until returned, moved or written
              off. Only returnable items can be placed in rooms.
            </p>
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">
            This is a consumable item, so it can only be issued to a staff
            member.
          </p>
        )}
        <div>
          <FieldLabel htmlFor="issue-note">Note</FieldLabel>
          <Textarea
            id="issue-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={mutation.isPending}
          />
        </div>
      </div>
    </Modal>
  );
};

export const ReturnModal = ({
  issue,
  onClose,
  onSuccess,
}: {
  issue: InventoryTransaction;
  onClose: () => void;
  onSuccess: SuccessHandler;
}) => {
  const [requestId] = useState(newRequestId);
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
    <Modal
      open
      onClose={() => !mutation.isPending && onClose()}
      title="Return issued stock"
      subtitle={`${issue.item.name} · ${remaining} ${issue.item.unit} outstanding`}
      footer={
        <ModalActions
          saving={mutation.isPending}
          onClose={onClose}
          onSubmit={submit}
          label="Record return"
        />
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't record this return">
            {error}
          </Banner>
        ) : null}
        <div>
          <FieldLabel htmlFor="return-quantity">
            Quantity ({issue.item.unit})
          </FieldLabel>
          <Input
            id="return-quantity"
            inputMode="numeric"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            disabled={mutation.isPending}
          />
        </div>
        <div>
          <FieldLabel htmlFor="return-note">Note</FieldLabel>
          <Textarea
            id="return-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={mutation.isPending}
          />
        </div>
      </div>
    </Modal>
  );
};

export const WriteOffModal = ({
  item,
  onClose,
  onSuccess,
}: {
  item: InventoryItem;
  onClose: () => void;
  onSuccess: SuccessHandler;
}) => {
  const [requestId] = useState(newRequestId);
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
    <Modal
      open
      onClose={() => !mutation.isPending && onClose()}
      title="Write off stock"
      subtitle={`${item.name} · available ${item.quantity} ${item.unit}`}
      footer={
        <ModalActions
          saving={mutation.isPending}
          onClose={onClose}
          onSubmit={submit}
          label="Write off"
        />
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't write off this stock">
            {error}
          </Banner>
        ) : null}
        <div>
          <FieldLabel htmlFor="writeoff-quantity">
            Quantity ({item.unit})
          </FieldLabel>
          <Input
            id="writeoff-quantity"
            inputMode="numeric"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            disabled={mutation.isPending}
          />
        </div>
        <div>
          <FieldLabel htmlFor="writeoff-note">Reason</FieldLabel>
          <Textarea
            id="writeoff-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={mutation.isPending}
            placeholder="Broken beyond repair"
          />
        </div>
      </div>
    </Modal>
  );
};

export const AdjustModal = ({
  item,
  onClose,
  onSuccess,
}: {
  item: InventoryItem;
  onClose: () => void;
  onSuccess: SuccessHandler;
}) => {
  const [requestId] = useState(newRequestId);
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mutation = useAdjustInventory();

  const submit = () => {
    setError(null);
    const parsedQuantity = parseSignedNonZeroInt(quantity);
    if (parsedQuantity === null) {
      setError('Enter a non-zero whole number, e.g. 10 for opening stock or -2 for shrinkage.');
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
    <Modal
      open
      onClose={() => !mutation.isPending && onClose()}
      title="Adjust stock"
      subtitle={`${item.name} · current ${item.quantity} ${item.unit}`}
      footer={
        <ModalActions
          saving={mutation.isPending}
          onClose={onClose}
          onSubmit={submit}
          label="Record adjustment"
        />
      }
    >
      <div className="space-y-3">
        {error ? (
          <Banner tone="danger" title="Couldn't record this adjustment">
            {error}
          </Banner>
        ) : null}
        <div>
          <FieldLabel htmlFor="adjust-quantity">
            Signed quantity ({item.unit})
          </FieldLabel>
          <Input
            id="adjust-quantity"
            inputMode="numeric"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            disabled={mutation.isPending}
            placeholder="Positive adds stock, negative removes; opening stock is positive"
          />
        </div>
        <div>
          <FieldLabel htmlFor="adjust-note">Reason / note</FieldLabel>
          <Textarea
            id="adjust-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={mutation.isPending}
            placeholder="Opening stock"
          />
        </div>
      </div>
    </Modal>
  );
};
