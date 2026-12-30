import { api } from '@/lib/apiClient';
import {
  inventoryCategoryArraySchema,
  inventoryCategorySchema,
  inventoryItemPageSchema,
  inventoryItemSchema,
  inventoryLocationArraySchema,
  inventoryLocationDetailSchema,
  inventoryInChargeRoomArraySchema,
  inventoryMyWriteOffRequestArraySchema,
  inventoryMyWriteOffRequestSchema,
  inventoryFinesResponseSchema,
  inventoryMyFinesResponseSchema,
  inventoryStaffFineSchema,
  inventoryStaffArraySchema,
  inventoryStudentSearchResultArraySchema,
  inventoryWriteOffRequestArraySchema,
  inventoryWriteOffRequestSchema,
  inventorySummarySchema,
  inventoryTransactionArraySchema,
  inventoryTransactionPageSchema,
  inventoryTransactionSchema,
  setAccountantResponseSchema,
  type AdjustInventoryBody,
  type ApproveWriteOffRequestBody,
  type CreateInventoryFineBody,
  type CreateInventoryItemBody,
  type CreateInventoryLocationBody,
  type CreateWriteOffRequestBody,
  type InventoryFineQuery,
  type InventoryItemQuery,
  type InventoryStudentQuery,
  type MoveInventoryFromLocationBody,
  type PayInventoryFineBody,
  type RoomItemActionBody,
  type WaiveInventoryFineBody,
  type WriteOffFromLocationBody,
  type InventorySummary,
  type InventoryTransactionQuery,
  type IssueInventoryBody,
  type PurchaseInventoryBody,
  type RejectWriteOffRequestBody,
  type ReturnInventoryBody,
  type UpdateInventoryItemBody,
  type WriteOffInventoryBody,
  type WriteOffRequestQuery,
} from '@/types/inventory';
import { deleteResponseSchema } from '@/types/library';

const cleanParams = (params: object): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );

export const listInventoryCategories = async () => {
  const res = await api.get('/inventory/categories');
  return inventoryCategoryArraySchema.parse(res.data);
};

export const createInventoryCategory = async (name: string) => {
  const res = await api.post('/inventory/categories', { name });
  return inventoryCategorySchema.parse(res.data);
};

export const updateInventoryCategory = async (id: string, name: string) => {
  const res = await api.patch(`/inventory/categories/${id}`, { name });
  return inventoryCategorySchema.parse(res.data);
};

export const deleteInventoryCategory = async (id: string) => {
  const res = await api.delete(`/inventory/categories/${id}`);
  return deleteResponseSchema.parse(res.data);
};

export const listInventoryItems = async (params: InventoryItemQuery = {}) => {
  const res = await api.get('/inventory/items', {
    params: cleanParams(params),
  });
  return inventoryItemPageSchema.parse(res.data);
};

export const getInventoryItem = async (id: string) => {
  const res = await api.get(`/inventory/items/${id}`);
  return inventoryItemSchema.parse(res.data);
};

export const createInventoryItem = async (body: CreateInventoryItemBody) => {
  const res = await api.post('/inventory/items', body);
  return inventoryItemSchema.parse(res.data);
};

export const updateInventoryItem = async (
  id: string,
  body: UpdateInventoryItemBody,
) => {
  const res = await api.patch(`/inventory/items/${id}`, body);
  return inventoryItemSchema.parse(res.data);
};

export const deactivateInventoryItem = async (id: string) => {
  const res = await api.patch(`/inventory/items/${id}/deactivate`);
  return inventoryItemSchema.parse(res.data);
};

export const reactivateInventoryItem = async (id: string) => {
  const res = await api.patch(`/inventory/items/${id}/reactivate`);
  return inventoryItemSchema.parse(res.data);
};

export const purchaseInventory = async (body: PurchaseInventoryBody) => {
  const res = await api.post('/inventory/transactions/purchase', body);
  return inventoryTransactionSchema.parse(res.data);
};

export const issueInventory = async (body: IssueInventoryBody) => {
  const res = await api.post('/inventory/transactions/issue', body);
  return inventoryTransactionSchema.parse(res.data);
};

export const returnInventory = async (body: ReturnInventoryBody) => {
  const res = await api.post('/inventory/transactions/return', body);
  return inventoryTransactionSchema.parse(res.data);
};

export const writeOffInventory = async (body: WriteOffInventoryBody) => {
  const res = await api.post('/inventory/transactions/write-off', body);
  return inventoryTransactionSchema.parse(res.data);
};

export const adjustInventory = async (body: AdjustInventoryBody) => {
  const res = await api.post('/inventory/transactions/adjust', body);
  return inventoryTransactionSchema.parse(res.data);
};

export const listInventoryTransactions = async (
  params: InventoryTransactionQuery = {},
) => {
  const res = await api.get('/inventory/transactions', {
    params: cleanParams(params),
  });
  return inventoryTransactionPageSchema.parse(res.data);
};

export const listOutstandingIssues = async () => {
  const res = await api.get('/inventory/outstanding');
  return inventoryTransactionArraySchema.parse(res.data);
};

export const getInventorySummary = async (params: {
  from?: string;
  to?: string;
} = {}): Promise<InventorySummary> => {
  const res = await api.get('/inventory/summary', {
    params: cleanParams(params),
  });
  return inventorySummarySchema.parse(res.data);
};

export const listInventoryStaff = async () => {
  const res = await api.get('/inventory/staff');
  return inventoryStaffArraySchema.parse(res.data);
};

export const setAccountant = async (userId: string, isAccountant: boolean) => {
  const res = await api.patch(`/inventory/accountants/${userId}`, {
    isAccountant,
  });
  return setAccountantResponseSchema.parse(res.data);
};

// ───────────────────────────── rooms / locations ─────────────────────────────

export const listInventoryLocations = async () => {
  const res = await api.get('/inventory/locations');
  return inventoryLocationArraySchema.parse(res.data);
};

export const getInventoryLocation = async (id: string) => {
  const res = await api.get(`/inventory/locations/${id}`);
  return inventoryLocationDetailSchema.parse(res.data);
};

export const createInventoryLocation = async (
  body: CreateInventoryLocationBody,
) => {
  const res = await api.post('/inventory/locations', body);
  return inventoryLocationDetailSchema.parse(res.data);
};

export const updateInventoryLocation = async (id: string, name: string) => {
  const res = await api.patch(`/inventory/locations/${id}`, { name });
  return inventoryLocationDetailSchema.parse(res.data);
};

export const deactivateInventoryLocation = async (id: string) => {
  const res = await api.patch(`/inventory/locations/${id}/deactivate`);
  return inventoryLocationDetailSchema.parse(res.data);
};

export const reactivateInventoryLocation = async (id: string) => {
  const res = await api.patch(`/inventory/locations/${id}/reactivate`);
  return inventoryLocationDetailSchema.parse(res.data);
};

export const placeInventoryInLocation = async (
  locationId: string,
  body: RoomItemActionBody,
) => {
  const res = await api.post(`/inventory/locations/${locationId}/place`, body);
  return inventoryTransactionArraySchema.parse(res.data);
};

export const sendInventoryBackFromLocation = async (
  locationId: string,
  body: RoomItemActionBody,
) => {
  const res = await api.post(
    `/inventory/locations/${locationId}/send-back`,
    body,
  );
  return inventoryTransactionArraySchema.parse(res.data);
};

export const moveInventoryFromLocation = async (
  locationId: string,
  body: MoveInventoryFromLocationBody,
) => {
  const res = await api.post(`/inventory/locations/${locationId}/move`, body);
  return inventoryTransactionArraySchema.parse(res.data);
};

export const writeOffInventoryFromLocation = async (
  locationId: string,
  body: WriteOffFromLocationBody,
) => {
  const res = await api.post(
    `/inventory/locations/${locationId}/write-off`,
    body,
  );
  return inventoryTransactionArraySchema.parse(res.data);
};

// ───────────────────────── lab in-charge / write-off requests ─────────────────────────

export const setInventoryLocationInCharge = async (
  id: string,
  inChargeId: string | null,
) => {
  const res = await api.patch(`/inventory/locations/${id}/in-charge`, {
    inChargeId,
  });
  return inventoryLocationDetailSchema.parse(res.data);
};

export const listMyLabs = async () => {
  const res = await api.get('/inventory/my-labs');
  return inventoryInChargeRoomArraySchema.parse(res.data);
};

export const listMyWriteOffRequests = async () => {
  const res = await api.get('/inventory/my-labs/requests');
  return inventoryMyWriteOffRequestArraySchema.parse(res.data);
};

export const createWriteOffRequest = async (
  body: CreateWriteOffRequestBody,
) => {
  const res = await api.post('/inventory/write-off-requests', body);
  return inventoryMyWriteOffRequestSchema.parse(res.data);
};

export const listWriteOffRequests = async (
  params: WriteOffRequestQuery = {},
) => {
  const res = await api.get('/inventory/write-off-requests', {
    params: cleanParams(params),
  });
  return inventoryWriteOffRequestArraySchema.parse(res.data);
};

export const approveWriteOffRequest = async (
  id: string,
  body: ApproveWriteOffRequestBody = {},
) => {
  const res = await api.post(
    `/inventory/write-off-requests/${id}/approve`,
    body,
  );
  return inventoryWriteOffRequestSchema.parse(res.data);
};

export const rejectWriteOffRequest = async (
  id: string,
  body: RejectWriteOffRequestBody,
) => {
  const res = await api.post(`/inventory/write-off-requests/${id}/reject`, body);
  return inventoryWriteOffRequestSchema.parse(res.data);
};

// ───────────────────────────── inventory fines ─────────────────────────────

export const searchInventoryStudents = async (
  params: InventoryStudentQuery = {},
) => {
  const res = await api.get('/inventory/students', {
    params: cleanParams(params),
  });
  return inventoryStudentSearchResultArraySchema.parse(res.data);
};

export const addInventoryFineToWriteOffRequest = async (
  id: string,
  body: CreateInventoryFineBody,
) => {
  const res = await api.post(`/inventory/write-off-requests/${id}/fine`, body);
  return inventoryStaffFineSchema.parse(res.data);
};

export const listInventoryFines = async (params: InventoryFineQuery = {}) => {
  const res = await api.get('/inventory/fines', {
    params: cleanParams(params),
  });
  return inventoryFinesResponseSchema.parse(res.data);
};

export const payInventoryFine = async (
  id: string,
  body: PayInventoryFineBody = {},
) => {
  const res = await api.post(`/inventory/fines/${id}/pay`, body);
  return inventoryStaffFineSchema.parse(res.data);
};

export const waiveInventoryFine = async (
  id: string,
  body: WaiveInventoryFineBody,
) => {
  const res = await api.post(`/inventory/fines/${id}/waive`, body);
  return inventoryStaffFineSchema.parse(res.data);
};

export const listMyInventoryFines = async () => {
  const res = await api.get('/inventory/my-fines');
  return inventoryMyFinesResponseSchema.parse(res.data);
};
