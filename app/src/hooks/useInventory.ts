import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  adjustInventory,
  addInventoryFineToWriteOffRequest,
  approveWriteOffRequest,
  createInventoryCategory,
  createWriteOffRequest,
  createInventoryItem,
  createInventoryLocation,
  deactivateInventoryItem,
  deactivateInventoryLocation,
  deleteInventoryCategory,
  getInventoryItem,
  getInventoryLocation,
  getInventorySummary,
  issueInventory,
  listInventoryCategories,
  listInventoryFines,
  listInventoryItems,
  listInventoryLocations,
  listInventoryStaff,
  listMyInventoryFines,
  listMyLabs,
  listMyWriteOffRequests,
  listWriteOffRequests,
  listInventoryTransactions,
  listOutstandingIssues,
  moveInventoryFromLocation,
  payInventoryFine,
  placeInventoryInLocation,
  purchaseInventory,
  reactivateInventoryItem,
  reactivateInventoryLocation,
  rejectWriteOffRequest,
  returnInventory,
  searchInventoryStudents,
  sendInventoryBackFromLocation,
  setAccountant,
  setInventoryLocationInCharge,
  updateInventoryCategory,
  updateInventoryItem,
  updateInventoryLocation,
  waiveInventoryFine,
  writeOffInventory,
  writeOffInventoryFromLocation,
} from '@/src/api/inventory';
import type {
  AdjustInventoryBody,
  ApproveWriteOffRequestBody,
  CreateInventoryFineBody,
  CreateInventoryItemBody,
  CreateInventoryLocationBody,
  CreateWriteOffRequestBody,
  InventoryFineQuery,
  InventoryItemQuery,
  InventoryStudentQuery,
  InventoryTransactionQuery,
  IssueInventoryBody,
  MoveInventoryFromLocationBody,
  PayInventoryFineBody,
  PurchaseInventoryBody,
  RejectWriteOffRequestBody,
  ReturnInventoryBody,
  RoomItemActionBody,
  UpdateInventoryItemBody,
  WaiveInventoryFineBody,
  WriteOffFromLocationBody,
  WriteOffInventoryBody,
  WriteOffRequestQuery,
} from '@/src/types/inventory';

/** Admin or an active Teacher whose `isAccountant` flag is set. */
export const useCanAccessInventory = () => {
  const { user, role } = useAuth();
  return role === 'Admin' || (role === 'Teacher' && user?.isAccountant === true);
};

/** Inventory staff excluding Admin — mirrors `useIsLibraryStaff`. */
export const useIsInventoryStaff = () => {
  const { user, role } = useAuth();
  return role === 'Teacher' && user?.isAccountant === true;
};

/** Teacher assigned in charge of at least one room (`/auth/me.isInCharge`). */
export const useCanAccessInChargeLabs = () => {
  const { user, role } = useAuth();
  return role === 'Teacher' && user?.isInCharge === true;
};

const useInvalidateInventory = () => {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
  };
};

export const useInventoryCategories = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'categories'],
    queryFn: listInventoryCategories,
    enabled: isAuthenticated && enabled,
  });
};

export const useInventoryItems = (
  params: InventoryItemQuery,
  enabled = true,
) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'items', params],
    queryFn: () => listInventoryItems(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useInventoryItem = (id: string) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'item', id],
    queryFn: () => getInventoryItem(id),
    enabled: isAuthenticated && !!id,
  });
};

export const useInventoryTransactions = (
  params: InventoryTransactionQuery,
  enabled = true,
) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'transactions', params],
    queryFn: () => listInventoryTransactions(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useOutstandingIssues = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'outstanding'],
    queryFn: listOutstandingIssues,
    enabled: isAuthenticated && enabled,
  });
};

export const useInventorySummary = (
  params: { from?: string; to?: string } = {},
  enabled = true,
) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'summary', params],
    queryFn: () => getInventorySummary(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useInventoryStaff = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'staff'],
    queryFn: listInventoryStaff,
    enabled: isAuthenticated && enabled,
  });
};

export const useInventoryLocations = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'locations'],
    queryFn: listInventoryLocations,
    enabled: isAuthenticated && enabled,
  });
};

export const useInventoryLocation = (id: string) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'location', id],
    queryFn: () => getInventoryLocation(id),
    enabled: isAuthenticated && !!id,
  });
};

export const useMyLabs = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'my-labs'],
    queryFn: listMyLabs,
    enabled: isAuthenticated && enabled,
  });
};

export const useMyWriteOffRequests = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'my-write-off-requests'],
    queryFn: listMyWriteOffRequests,
    enabled: isAuthenticated && enabled,
  });
};

export const useWriteOffRequests = (
  params: WriteOffRequestQuery = {},
  enabled = true,
) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'write-off-requests', params],
    queryFn: () => listWriteOffRequests(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useSearchInventoryStudents = (
  params: InventoryStudentQuery,
  enabled = true,
) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'students', params],
    queryFn: () => searchInventoryStudents(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useInventoryFines = (
  params: InventoryFineQuery = {},
  enabled = true,
) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'fines', params],
    queryFn: () => listInventoryFines(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useMyInventoryFines = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['inventory', 'my-fines'],
    queryFn: listMyInventoryFines,
    enabled: isAuthenticated && enabled,
  });
};

// ───────────────────────────── mutations ─────────────────────────────

const useInventoryMutation = <TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
) => {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn,
    onSuccess: () => invalidate(),
  });
};

export const useCreateInventoryCategory = () =>
  useInventoryMutation((name: string) => createInventoryCategory(name));

export const useUpdateInventoryCategory = () =>
  useInventoryMutation(({ id, name }: { id: string; name: string }) =>
    updateInventoryCategory(id, name),
  );

export const useDeleteInventoryCategory = () =>
  useInventoryMutation((id: string) => deleteInventoryCategory(id));

export const useCreateInventoryItem = () =>
  useInventoryMutation((body: CreateInventoryItemBody) =>
    createInventoryItem(body),
  );

export const useUpdateInventoryItem = () =>
  useInventoryMutation(
    ({ id, body }: { id: string; body: UpdateInventoryItemBody }) =>
      updateInventoryItem(id, body),
  );

export const useDeactivateInventoryItem = () =>
  useInventoryMutation((id: string) => deactivateInventoryItem(id));

export const useReactivateInventoryItem = () =>
  useInventoryMutation((id: string) => reactivateInventoryItem(id));

export const usePurchaseInventory = () =>
  useInventoryMutation((body: PurchaseInventoryBody) => purchaseInventory(body));

export const useIssueInventory = () =>
  useInventoryMutation((body: IssueInventoryBody) => issueInventory(body));

export const useReturnInventory = () =>
  useInventoryMutation((body: ReturnInventoryBody) => returnInventory(body));

export const useWriteOffInventory = () =>
  useInventoryMutation((body: WriteOffInventoryBody) => writeOffInventory(body));

export const useAdjustInventory = () =>
  useInventoryMutation((body: AdjustInventoryBody) => adjustInventory(body));

export const useSetAccountant = () => {
  const invalidate = useInvalidateInventory();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      isAccountant,
    }: {
      userId: string;
      isAccountant: boolean;
    }) => setAccountant(userId, isAccountant),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['teachers'] });
    },
  });
};


export const useCreateInventoryLocation = () =>
  useInventoryMutation((body: CreateInventoryLocationBody) =>
    createInventoryLocation(body),
  );

export const useUpdateInventoryLocation = () =>
  useInventoryMutation(({ id, name }: { id: string; name: string }) =>
    updateInventoryLocation(id, name),
  );

export const useDeactivateInventoryLocation = () =>
  useInventoryMutation((id: string) => deactivateInventoryLocation(id));

export const useReactivateInventoryLocation = () =>
  useInventoryMutation((id: string) => reactivateInventoryLocation(id));

export const usePlaceInventoryInLocation = () =>
  useInventoryMutation(
    ({ locationId, body }: { locationId: string; body: RoomItemActionBody }) =>
      placeInventoryInLocation(locationId, body),
  );

export const useSendInventoryBackFromLocation = () =>
  useInventoryMutation(
    ({ locationId, body }: { locationId: string; body: RoomItemActionBody }) =>
      sendInventoryBackFromLocation(locationId, body),
  );

export const useMoveInventoryFromLocation = () =>
  useInventoryMutation(
    ({
      locationId,
      body,
    }: {
      locationId: string;
      body: MoveInventoryFromLocationBody;
    }) => moveInventoryFromLocation(locationId, body),
  );

export const useWriteOffInventoryFromLocation = () =>
  useInventoryMutation(
    ({
      locationId,
      body,
    }: {
      locationId: string;
      body: WriteOffFromLocationBody;
    }) => writeOffInventoryFromLocation(locationId, body),
  );

export const useSetInventoryLocationInCharge = () => {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: ({
      id,
      inChargeId,
    }: {
      id: string;
      inChargeId: string | null;
    }) => setInventoryLocationInCharge(id, inChargeId),
    onSuccess: () => invalidate(),
  });
};

export const useCreateWriteOffRequest = () =>
  useInventoryMutation((body: CreateWriteOffRequestBody) =>
    createWriteOffRequest(body),
  );

export const useApproveWriteOffRequest = () =>
  useInventoryMutation(
    ({
      id,
      body = {},
    }: {
      id: string;
      body?: ApproveWriteOffRequestBody;
    }) => approveWriteOffRequest(id, body),
  );

export const useRejectWriteOffRequest = () =>
  useInventoryMutation(
    ({ id, body }: { id: string; body: RejectWriteOffRequestBody }) =>
      rejectWriteOffRequest(id, body),
  );

export const useAddInventoryFine = () =>
  useInventoryMutation(
    ({ id, body }: { id: string; body: CreateInventoryFineBody }) =>
      addInventoryFineToWriteOffRequest(id, body),
  );

export const usePayInventoryFine = () =>
  useInventoryMutation(
    ({ id, body = {} }: { id: string; body?: PayInventoryFineBody }) =>
      payInventoryFine(id, body),
  );

export const useWaiveInventoryFine = () =>
  useInventoryMutation(
    ({ id, body }: { id: string; body: WaiveInventoryFineBody }) =>
      waiveInventoryFine(id, body),
  );
