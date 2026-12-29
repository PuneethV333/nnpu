import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  cancelReservation,
  createBook,
  createCategory,
  createCopy,
  createPolicy,
  createReservation,
  deleteBook,
  deleteCategory,
  deleteCopy,
  deletePolicy,
  getBook,
  issueLoan,
  listCategories,
  listCopies,
  listFines,
  listLoans,
  listMyFines,
  listMyLoans,
  listMyReservations,
  listPolicies,
  markLoanLost,
  payFine,
  renewLoan,
  returnLoan,
  searchBooks,
  searchBorrowers,
  setLibrarian,
  updateBook,
  updateCategory,
  updateCopy,
  updatePolicy,
  waiveFine,
} from '@/api/library';
import type {
  BookSearchParams,
  BorrowerSearchParams,
  CreateBookBody,
  CreateBookCopyBody,
  CreateCategoryBody,
  CreatePolicyBody,
  FineQuery,
  LoanQuery,
  MyLoanQuery,
  UpdateBookBody,
  UpdateBookCopyBody,
  UpdateCategoryBody,
  UpdatePolicyBody,
} from '@/types/library';

/** Admin, or a Teacher whose `isLibrarian` flag is set (from `/auth/me`). */
export const useIsLibraryStaff = () => {
  const { user, role } = useAuth();
  return role === 'Admin' || (role === 'Teacher' && user?.isLibrarian === true);
};

/**
 * Whether the signed-in role can open the Library module. Students borrow,
 * library staff manage the desk, and non-librarian teachers have no access.
 */
export const useCanAccessLibrary = () => {
  const { user, role } = useAuth();
  return (
    role === 'Student' ||
    role === 'Admin' ||
    (role === 'Teacher' && user?.isLibrarian === true)
  );
};

const useInvalidateLibrary = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: ['library'] });
};

export const useSearchBooks = (params: BookSearchParams) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'books', params],
    queryFn: () => searchBooks(params),
    enabled: isAuthenticated,
  });
};

export const useSearchBorrowers = (
  params: BorrowerSearchParams,
  enabled = true,
) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'borrowers', params],
    queryFn: () => searchBorrowers(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useBook = (id: string) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'book', id],
    queryFn: () => getBook(id),
    enabled: isAuthenticated && !!id,
  });
};

export const useCategories = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'categories'],
    queryFn: listCategories,
    enabled: isAuthenticated && enabled,
  });
};

export const useCopies = (bookId: string, enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'copies', bookId],
    queryFn: () => listCopies(bookId),
    enabled: isAuthenticated && !!bookId && enabled,
  });
};

export const usePolicies = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'policies'],
    queryFn: listPolicies,
    enabled: isAuthenticated && enabled,
  });
};

export const useMyLoans = (params: MyLoanQuery = {}, enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'my-loans', params],
    queryFn: () => listMyLoans(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useLoans = (params: LoanQuery = {}, enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'loans', params],
    queryFn: () => listLoans(params),
    enabled: isAuthenticated && enabled,
  });
};

export const useMyReservations = (enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'my-reservations'],
    queryFn: listMyReservations,
    enabled: isAuthenticated && enabled,
  });
};

export const useMyFines = (params: FineQuery = {}) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'my-fines', params],
    queryFn: () => listMyFines(params),
    enabled: isAuthenticated,
  });
};

export const useFines = (params: FineQuery = {}, enabled = true) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['library', 'fines', params],
    queryFn: () => listFines(params),
    enabled: isAuthenticated && enabled,
  });
};

// ───────────────────────────── mutations ─────────────────────────────

const useLibraryMutation = <TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
) => {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void invalidate();
    },
  });
};

export const useCreateBook = () =>
  useLibraryMutation((body: CreateBookBody) => createBook(body));

export const useUpdateBook = () =>
  useLibraryMutation(({ id, body }: { id: string; body: UpdateBookBody }) =>
    updateBook(id, body),
  );

export const useDeleteBook = () =>
  useLibraryMutation((id: string) => deleteBook(id));

export const useCreateCategory = () =>
  useLibraryMutation((body: CreateCategoryBody) => createCategory(body));

export const useUpdateCategory = () =>
  useLibraryMutation(({ id, body }: { id: string; body: UpdateCategoryBody }) =>
    updateCategory(id, body),
  );

export const useDeleteCategory = () =>
  useLibraryMutation((id: string) => deleteCategory(id));

export const useCreateCopy = () =>
  useLibraryMutation(
    ({ bookId, body }: { bookId: string; body: CreateBookCopyBody }) =>
      createCopy(bookId, body),
  );

export const useUpdateCopy = () =>
  useLibraryMutation(
    ({
      bookId,
      copyId,
      body,
    }: {
      bookId: string;
      copyId: string;
      body: UpdateBookCopyBody;
    }) => updateCopy(bookId, copyId, body),
  );

export const useDeleteCopy = () =>
  useLibraryMutation(({ bookId, copyId }: { bookId: string; copyId: string }) =>
    deleteCopy(bookId, copyId),
  );

export const useCreatePolicy = () =>
  useLibraryMutation((body: CreatePolicyBody) => createPolicy(body));

export const useUpdatePolicy = () =>
  useLibraryMutation(({ id, body }: { id: string; body: UpdatePolicyBody }) =>
    updatePolicy(id, body),
  );

export const useDeletePolicy = () =>
  useLibraryMutation((id: string) => deletePolicy(id));

export const useIssueLoan = () =>
  useLibraryMutation((body: { accessionNumber: string; borrowerId: string }) =>
    issueLoan(body),
  );

export const useReturnLoan = () =>
  useLibraryMutation(
    ({
      loanId,
      ...body
    }: {
      loanId: string;
      damageAmount?: number;
      damageNote?: string;
    }) => returnLoan(loanId, body),
  );

export const useRenewLoan = () =>
  useLibraryMutation((loanId: string) => renewLoan(loanId));

export const useMarkLoanLost = () =>
  useLibraryMutation(
    ({ loanId, ...body }: { loanId: string; amount?: number; note?: string }) =>
      markLoanLost(loanId, body),
  );

export const useCreateReservation = () =>
  useLibraryMutation((bookId: string) => createReservation(bookId));

export const useCancelReservation = () =>
  useLibraryMutation((reservationId: string) =>
    cancelReservation(reservationId),
  );

export const usePayFine = () =>
  useLibraryMutation(({ fineId, note }: { fineId: string; note?: string }) =>
    payFine(fineId, note),
  );

export const useWaiveFine = () =>
  useLibraryMutation(({ fineId, note }: { fineId: string; note: string }) =>
    waiveFine(fineId, note),
  );

export const useSetLibrarian = () => {
  const invalidate = useInvalidateLibrary();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      isLibrarian,
    }: {
      userId: string;
      isLibrarian: boolean;
    }) => setLibrarian(userId, isLibrarian),
    onSuccess: () => {
      void invalidate();
      void queryClient.invalidateQueries({ queryKey: ['teachers'] });
    },
  });
};
