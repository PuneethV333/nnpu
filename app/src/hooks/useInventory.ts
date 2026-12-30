import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  adjustInventory,
  createInventoryCategory,
  createInventoryItem,
  deactivateInventoryItem,
  deleteInventoryCategory,
  getInventoryItem,
  getInventorySummary,
  issueInventory,
  listInventoryCategories,
  listInventoryItems,
  listInventoryStaff,
  listInventoryTransactions,
  listOutstandingIssues,
  purchaseInventory,
  reactivateInventoryItem,
  returnInventory,
  setAccountant,
  updateInventoryCategory,
  updateInventoryItem,
  writeOffInventory,
} from '@/src/api/inventory';
import type {
  AdjustInventoryBody,
  CreateInventoryItemBody,
  InventoryItemQuery,
  InventoryTransactionQuery,
  IssueInventoryBody,
  PurchaseInventoryBody,
  ReturnInventoryBody,
  UpdateInventoryItemBody,
  WriteOffInventoryBody,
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
