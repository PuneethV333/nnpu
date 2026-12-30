import { api } from './client';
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
} from '@/src/types/inventory';
import { deleteResponseSchema } from '@/src/types/library';

const cleanParams = (params: object): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );

export const listInventoryCategories = async () =>
  inventoryCategoryArraySchema.parse(
    (await api.get('/inventory/categories')).data,
  );

export const createInventoryCategory = async (name: string) =>
  inventoryCategorySchema.parse(
    (await api.post('/inventory/categories', { name })).data,
  );

export const updateInventoryCategory = async (id: string, name: string) =>
  inventoryCategorySchema.parse(
    (await api.patch(`/inventory/categories/${id}`, { name })).data,
  );

export const deleteInventoryCategory = async (id: string) =>
  deleteResponseSchema.parse(
    (await api.delete(`/inventory/categories/${id}`)).data,
  );

export const listInventoryItems = async (params: InventoryItemQuery = {}) =>
  inventoryItemPageSchema.parse(
    (await api.get('/inventory/items', { params: cleanParams(params) })).data,
  );

export const getInventoryItem = async (id: string) =>
  inventoryItemSchema.parse((await api.get(`/inventory/items/${id}`)).data);

export const createInventoryItem = async (body: CreateInventoryItemBody) =>
  inventoryItemSchema.parse((await api.post('/inventory/items', body)).data);

export const updateInventoryItem = async (
  id: string,
  body: UpdateInventoryItemBody,
) =>
  inventoryItemSchema.parse(
    (await api.patch(`/inventory/items/${id}`, body)).data,
  );

export const deactivateInventoryItem = async (id: string) =>
  inventoryItemSchema.parse(
    (await api.patch(`/inventory/items/${id}/deactivate`)).data,
  );

export const reactivateInventoryItem = async (id: string) =>
  inventoryItemSchema.parse(
    (await api.patch(`/inventory/items/${id}/reactivate`)).data,
  );

export const purchaseInventory = async (body: PurchaseInventoryBody) =>
  inventoryTransactionSchema.parse(
    (await api.post('/inventory/transactions/purchase', body)).data,
  );

export const issueInventory = async (body: IssueInventoryBody) =>
  inventoryTransactionSchema.parse(
    (await api.post('/inventory/transactions/issue', body)).data,
  );

export const returnInventory = async (body: ReturnInventoryBody) =>
  inventoryTransactionSchema.parse(
    (await api.post('/inventory/transactions/return', body)).data,
  );

export const writeOffInventory = async (body: WriteOffInventoryBody) =>
  inventoryTransactionSchema.parse(
    (await api.post('/inventory/transactions/write-off', body)).data,
  );

export const adjustInventory = async (body: AdjustInventoryBody) =>
  inventoryTransactionSchema.parse(
    (await api.post('/inventory/transactions/adjust', body)).data,
  );

export const listInventoryTransactions = async (
  params: InventoryTransactionQuery = {},
) =>
  inventoryTransactionPageSchema.parse(
    (
      await api.get('/inventory/transactions', {
        params: cleanParams(params),
      })
    ).data,
  );

export const listOutstandingIssues = async () =>
  inventoryTransactionArraySchema.parse(
    (await api.get('/inventory/outstanding')).data,
  );

export const getInventorySummary = async (
  params: { from?: string; to?: string } = {},
): Promise<InventorySummary> =>
  inventorySummarySchema.parse(
    (await api.get('/inventory/summary', { params: cleanParams(params) })).data,
  );

export const listInventoryStaff = async () =>
  inventoryStaffArraySchema.parse((await api.get('/inventory/staff')).data);

export const setAccountant = async (userId: string, isAccountant: boolean) =>
  setAccountantResponseSchema.parse(
    (await api.patch(`/inventory/accountants/${userId}`, { isAccountant })).data,
  );

// ───────────────────────────── rooms / locations ─────────────────────────────

export const listInventoryLocations = async () =>
  inventoryLocationArraySchema.parse(
    (await api.get('/inventory/locations')).data,
  );

export const getInventoryLocation = async (id: string) =>
  inventoryLocationDetailSchema.parse(
    (await api.get(`/inventory/locations/${id}`)).data,
  );

export const createInventoryLocation = async (
  body: CreateInventoryLocationBody,
) =>
  inventoryLocationDetailSchema.parse(
    (await api.post('/inventory/locations', body)).data,
  );

export const updateInventoryLocation = async (id: string, name: string) =>
  inventoryLocationDetailSchema.parse(
    (await api.patch(`/inventory/locations/${id}`, { name })).data,
  );

export const deactivateInventoryLocation = async (id: string) =>
  inventoryLocationDetailSchema.parse(
    (await api.patch(`/inventory/locations/${id}/deactivate`)).data,
  );

export const reactivateInventoryLocation = async (id: string) =>
  inventoryLocationDetailSchema.parse(
    (await api.patch(`/inventory/locations/${id}/reactivate`)).data,
  );

export const placeInventoryInLocation = async (
  locationId: string,
  body: RoomItemActionBody,
) =>
  inventoryTransactionArraySchema.parse(
    (await api.post(`/inventory/locations/${locationId}/place`, body)).data,
  );

export const sendInventoryBackFromLocation = async (
  locationId: string,
  body: RoomItemActionBody,
) =>
  inventoryTransactionArraySchema.parse(
    (
      await api.post(`/inventory/locations/${locationId}/send-back`, body)
    ).data,
  );

export const moveInventoryFromLocation = async (
  locationId: string,
  body: MoveInventoryFromLocationBody,
) =>
  inventoryTransactionArraySchema.parse(
    (await api.post(`/inventory/locations/${locationId}/move`, body)).data,
  );

export const writeOffInventoryFromLocation = async (
  locationId: string,
  body: WriteOffFromLocationBody,
) =>
  inventoryTransactionArraySchema.parse(
    (
      await api.post(`/inventory/locations/${locationId}/write-off`, body)
    ).data,
  );

// ───────────────────────── lab in-charge / write-off requests ─────────────────────────

export const setInventoryLocationInCharge = async (
  id: string,
  inChargeId: string | null,
) =>
  inventoryLocationDetailSchema.parse(
    (await api.patch(`/inventory/locations/${id}/in-charge`, { inChargeId }))
      .data,
  );

export const listMyLabs = async () =>
  inventoryInChargeRoomArraySchema.parse(
    (await api.get('/inventory/my-labs')).data,
  );

export const listMyWriteOffRequests = async () =>
  inventoryMyWriteOffRequestArraySchema.parse(
    (await api.get('/inventory/my-labs/requests')).data,
  );

export const createWriteOffRequest = async (body: CreateWriteOffRequestBody) =>
  inventoryMyWriteOffRequestSchema.parse(
    (await api.post('/inventory/write-off-requests', body)).data,
  );

export const listWriteOffRequests = async (
  params: WriteOffRequestQuery = {},
) =>
  inventoryWriteOffRequestArraySchema.parse(
    (
      await api.get('/inventory/write-off-requests', {
        params: cleanParams(params),
      })
    ).data,
  );

export const approveWriteOffRequest = async (
  id: string,
  body: ApproveWriteOffRequestBody = {},
) =>
  inventoryWriteOffRequestSchema.parse(
    (
      await api.post(`/inventory/write-off-requests/${id}/approve`, body)
    ).data,
  );

export const rejectWriteOffRequest = async (
  id: string,
  body: RejectWriteOffRequestBody,
) =>
  inventoryWriteOffRequestSchema.parse(
    (
      await api.post(`/inventory/write-off-requests/${id}/reject`, body)
    ).data,
  );

// ───────────────────────────── inventory fines ─────────────────────────────

export const searchInventoryStudents = async (
  params: InventoryStudentQuery = {},
) =>
  inventoryStudentSearchResultArraySchema.parse(
    (await api.get('/inventory/students', { params: cleanParams(params) }))
      .data,
  );

export const addInventoryFineToWriteOffRequest = async (
  id: string,
  body: CreateInventoryFineBody,
) =>
  inventoryStaffFineSchema.parse(
    (await api.post(`/inventory/write-off-requests/${id}/fine`, body)).data,
  );

export const listInventoryFines = async (params: InventoryFineQuery = {}) =>
  inventoryFinesResponseSchema.parse(
    (await api.get('/inventory/fines', { params: cleanParams(params) })).data,
  );

export const payInventoryFine = async (
  id: string,
  body: PayInventoryFineBody = {},
) =>
  inventoryStaffFineSchema.parse(
    (await api.post(`/inventory/fines/${id}/pay`, body)).data,
  );

export const waiveInventoryFine = async (
  id: string,
  body: WaiveInventoryFineBody,
) =>
  inventoryStaffFineSchema.parse(
    (await api.post(`/inventory/fines/${id}/waive`, body)).data,
  );

export const listMyInventoryFines = async () =>
  inventoryMyFinesResponseSchema.parse(
    (await api.get('/inventory/my-fines')).data,
  );
