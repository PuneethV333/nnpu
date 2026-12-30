import { z } from 'zod';

/**
 * Inventory API schemas.
 *
 * Money (unitCost / purchase spend) is WHOLE RUPEES, like the library module.
 * Timestamps are instants; calendar filters (`from` / `to`) are sent as
 * YYYY-MM-DD and interpreted by the server in Asia/Kolkata.
 */

export const inventoryTransactionTypeSchema = z.enum([
  'Purchase',
  'Issue',
  'Return',
  'WriteOff',
  'Adjustment',
]);
export type InventoryTransactionType = z.infer<
  typeof inventoryTransactionTypeSchema
>;

const timestamp = z.coerce.date();

export const inventoryLocationTypeSchema = z.enum([
  'Classroom',
  'Lab',
  'Office',
  'Other',
]);
export type InventoryLocationType = z.infer<
  typeof inventoryLocationTypeSchema
>;

export const inventoryLocationSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: inventoryLocationTypeSchema,
  isActive: z.boolean(),
  itemCount: z.number(),
  totalUnits: z.number(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type InventoryLocation = z.infer<typeof inventoryLocationSchema>;
export const inventoryLocationArraySchema = z.array(inventoryLocationSchema);

export const inventoryLocationItemSchema = z.object({
  itemId: z.string(),
  name: z.string(),
  unit: z.string(),
  isReturnable: z.boolean(),
  quantity: z.number(),
  category: z
    .object({ id: z.string(), name: z.string() })
    .nullable()
    .optional(),
});
export type InventoryLocationItem = z.infer<typeof inventoryLocationItemSchema>;

export const inventoryLocationDetailSchema = inventoryLocationSchema.extend({
  items: z.array(inventoryLocationItemSchema),
});
export type InventoryLocationDetail = z.infer<
  typeof inventoryLocationDetailSchema
>;

export const inventoryCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: timestamp,
  updatedAt: timestamp,
  _count: z.object({ items: z.number() }).optional(),
});
export type InventoryCategory = z.infer<typeof inventoryCategorySchema>;
export const inventoryCategoryArraySchema = z.array(inventoryCategorySchema);

export const inventoryItemSchema = z.object({
  id: z.string(),
  categoryId: z.string().nullable(),
  name: z.string(),
  unit: z.string(),
  quantity: z.number(),
  reorderLevel: z.number(),
  isReturnable: z.boolean(),
  isActive: z.boolean(),
  shelf: z.string().nullable(),
  totalOwned: z.number(),
  createdAt: timestamp,
  updatedAt: timestamp,
  category: z
    .object({ id: z.string(), name: z.string() })
    .nullable()
    .optional(),
  locations: z
    .array(
      z.object({
        locationId: z.string(),
        locationName: z.string(),
        locationType: inventoryLocationTypeSchema,
        quantity: z.number(),
      }),
    )
    .optional(),
  isLowStock: z.boolean(),
});
export type InventoryItem = z.infer<typeof inventoryItemSchema>;

export const inventoryItemPageSchema = z.object({
  items: z.array(inventoryItemSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});
export type InventoryItemPage = z.infer<typeof inventoryItemPageSchema>;

export const inventoryPersonSchema = z.object({
  id: z.string(),
  details: z
    .object({ name: z.string().nullable().optional() })
    .nullable()
    .optional(),
});
export type InventoryPerson = z.infer<typeof inventoryPersonSchema>;

export const inventoryTransactionSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  type: inventoryTransactionTypeSchema,
  delta: z.number(),
  unitCost: z.number().nullable(),
  vendorName: z.string().nullable(),
  billNumber: z.string().nullable(),
  note: z.string().nullable(),
  issuedToId: z.string().nullable(),
  locationId: z.string().nullable(),
  issueId: z.string().nullable(),
  returnedQuantity: z.number(),
  recordedById: z.string(),
  requestId: z.string(),
  actionIndex: z.number(),
  createdAt: timestamp,
  updatedAt: timestamp,
  item: z.object({
    id: z.string(),
    name: z.string(),
    unit: z.string(),
    isReturnable: z.boolean(),
  }),
  issuedTo: inventoryPersonSchema.nullable().optional(),
  location: z
    .object({
      id: z.string(),
      name: z.string(),
      type: inventoryLocationTypeSchema,
    })
    .nullable()
    .optional(),
  recordedBy: inventoryPersonSchema,
  issue: z
    .object({ id: z.string(), createdAt: timestamp })
    .nullable()
    .optional(),
  remainingQuantity: z.number().nullable(),
});
export type InventoryTransaction = z.infer<typeof inventoryTransactionSchema>;

export const inventoryTransactionPageSchema = z.object({
  items: z.array(inventoryTransactionSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});
export type InventoryTransactionPage = z.infer<
  typeof inventoryTransactionPageSchema
>;

export const inventoryTransactionArraySchema = z.array(
  inventoryTransactionSchema,
);

export const inventorySummarySchema = z.object({
  itemCount: z.number(),
  lowStockCount: z.number(),
  outstandingCount: z.number(),
  purchaseSpend: z.number(),
});
export type InventorySummary = z.infer<typeof inventorySummarySchema>;

export const inventoryStaffSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
});
export type InventoryStaff = z.infer<typeof inventoryStaffSchema>;
export const inventoryStaffArraySchema = z.array(inventoryStaffSchema);

export const setAccountantResponseSchema = z.object({
  userId: z.string(),
  isAccountant: z.boolean(),
});
export type SetAccountantResponse = z.infer<
  typeof setAccountantResponseSchema
>;

// ───────────────────────────── request bodies ─────────────────────────────

export type InventoryItemQuery = {
  search?: string;
  categoryId?: string;
  lowStock?: boolean;
  active?: boolean;
  page?: number;
  pageSize?: number;
};

export type CreateInventoryItemBody = {
  name: string;
  categoryId?: string;
  unit: string;
  reorderLevel?: number;
  isReturnable?: boolean;
  shelf?: string;
};

export type UpdateInventoryItemBody = Partial<{
  name: string;
  categoryId: string | null;
  unit: string;
  reorderLevel: number;
  isReturnable: boolean;
  shelf: string | null;
}>;

export type InventoryTransactionQuery = {
  itemId?: string;
  type?: InventoryTransactionType;
  personId?: string;
  locationId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
};

export type PurchaseInventoryBody = {
  itemId: string;
  quantity: number;
  unitCost?: number;
  vendorName?: string;
  billNumber?: string;
  note?: string;
  requestId: string;
};

export type IssueInventoryBody = {
  itemId: string;
  quantity: number;
  issuedToId?: string;
  locationId?: string;
  note?: string;
  requestId: string;
};

export type CreateInventoryLocationBody = {
  name: string;
  type: InventoryLocationType;
};

export type RoomItemActionBody = {
  itemId: string;
  quantity: number;
  note?: string;
  requestId: string;
};

export type MoveInventoryFromLocationBody = RoomItemActionBody & {
  toLocationId: string;
};

export type WriteOffFromLocationBody = RoomItemActionBody & {
  note: string;
};

export type ReturnInventoryBody = {
  issueId: string;
  quantity: number;
  note?: string;
  requestId: string;
};

export type WriteOffInventoryBody = {
  itemId: string;
  quantity: number;
  note: string;
  requestId: string;
};

export type AdjustInventoryBody = {
  itemId: string;
  quantity: number;
  note: string;
  requestId: string;
};
