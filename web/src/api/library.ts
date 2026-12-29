import { api } from '@/lib/apiClient';
import {
  bookCopyArraySchema,
  bookCopySchema,
  bookSchema,
  bookSearchResultSchema,
  borrowerSearchResultSchema,
  cancelReservationResponseSchema,
  categoryArraySchema,
  categorySchema,
  deleteResponseSchema,
  finesResponseSchema,
  fineSchema,
  libraryPolicyArraySchema,
  libraryPolicySchema,
  loanArraySchema,
  loanSchema,
  reservationArraySchema,
  reservationSchema,
  setLibrarianResponseSchema,
  type BookSearchParams,
  type BorrowerSearchParams,
  type CreateBookBody,
  type CreateBookCopyBody,
  type CreateCategoryBody,
  type CreatePolicyBody,
  type FineQuery,
  type LoanQuery,
  type MyLoanQuery,
  type UpdateBookBody,
  type UpdateBookCopyBody,
  type UpdateCategoryBody,
  type UpdatePolicyBody,
} from '@/types/library';

const cleanParams = (params: object): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );

export const searchBooks = async (params: BookSearchParams) => {
  const res = await api.get('/library/books', {
    params: cleanParams(params),
  });
  return bookSearchResultSchema.parse(res.data);
};

export const searchBorrowers = async (params: BorrowerSearchParams) => {
  const res = await api.get('/library/borrowers', {
    params: cleanParams(params),
  });
  return borrowerSearchResultSchema.parse(res.data);
};

export const getBook = async (id: string) => {
  const res = await api.get(`/library/books/${id}`);
  return bookSchema.parse(res.data);
};

export const createBook = async (body: CreateBookBody) => {
  const res = await api.post('/library/books', body);
  return bookSchema.parse(res.data);
};

export const updateBook = async (id: string, body: UpdateBookBody) => {
  const res = await api.patch(`/library/books/${id}`, body);
  return bookSchema.parse(res.data);
};

export const deleteBook = async (id: string) => {
  const res = await api.delete(`/library/books/${id}`);
  return deleteResponseSchema.parse(res.data);
};

export const listCategories = async () => {
  const res = await api.get('/library/categories');
  return categoryArraySchema.parse(res.data);
};

export const createCategory = async (body: CreateCategoryBody) => {
  const res = await api.post('/library/categories', body);
  return categorySchema.parse(res.data);
};

export const updateCategory = async (id: string, body: UpdateCategoryBody) => {
  const res = await api.patch(`/library/categories/${id}`, body);
  return categorySchema.parse(res.data);
};

export const deleteCategory = async (id: string) => {
  const res = await api.delete(`/library/categories/${id}`);
  return deleteResponseSchema.parse(res.data);
};

export const listCopies = async (bookId: string) => {
  const res = await api.get(`/library/books/${bookId}/copies`);
  return bookCopyArraySchema.parse(res.data);
};

export const createCopy = async (bookId: string, body: CreateBookCopyBody) => {
  const res = await api.post(`/library/books/${bookId}/copies`, body);
  return bookCopySchema.parse(res.data);
};

export const updateCopy = async (
  bookId: string,
  copyId: string,
  body: UpdateBookCopyBody,
) => {
  const res = await api.patch(`/library/books/${bookId}/copies/${copyId}`, body);
  return bookCopySchema.parse(res.data);
};

export const deleteCopy = async (bookId: string, copyId: string) => {
  const res = await api.delete(`/library/books/${bookId}/copies/${copyId}`);
  return deleteResponseSchema.parse(res.data);
};

export const listPolicies = async () => {
  const res = await api.get('/library/policies');
  return libraryPolicyArraySchema.parse(res.data);
};

export const createPolicy = async (body: CreatePolicyBody) => {
  const res = await api.post('/library/policies', body);
  return libraryPolicySchema.parse(res.data);
};

export const updatePolicy = async (id: string, body: UpdatePolicyBody) => {
  const res = await api.patch(`/library/policies/${id}`, body);
  return libraryPolicySchema.parse(res.data);
};

export const deletePolicy = async (id: string) => {
  const res = await api.delete(`/library/policies/${id}`);
  return deleteResponseSchema.parse(res.data);
};

export const issueLoan = async (body: {
  accessionNumber: string;
  borrowerId: string;
}) => {
  const res = await api.post('/library/loans', body);
  return loanSchema.parse(res.data);
};

export const listLoans = async (params: LoanQuery = {}) => {
  const res = await api.get('/library/loans', { params: cleanParams(params) });
  return loanArraySchema.parse(res.data);
};

export const listMyLoans = async (params: MyLoanQuery = {}) => {
  const res = await api.get('/library/me/loans', {
    params: cleanParams(params),
  });
  return loanArraySchema.parse(res.data);
};

export const returnLoan = async (
  loanId: string,
  body: { damageAmount?: number; damageNote?: string },
) => {
  const res = await api.post(`/library/loans/${loanId}/return`, body);
  return loanSchema.parse(res.data);
};

export const renewLoan = async (loanId: string) => {
  const res = await api.post(`/library/loans/${loanId}/renew`);
  return loanSchema.parse(res.data);
};

export const markLoanLost = async (
  loanId: string,
  body: { amount?: number; note?: string },
) => {
  const res = await api.post(`/library/loans/${loanId}/lost`, body);
  return loanSchema.parse(res.data);
};

export const createReservation = async (bookId: string) => {
  const res = await api.post('/library/reservations', { bookId });
  return reservationSchema.parse(res.data);
};

export const listMyReservations = async () => {
  const res = await api.get('/library/me/reservations');
  return reservationArraySchema.parse(res.data);
};

export const cancelReservation = async (reservationId: string) => {
  const res = await api.delete(`/library/reservations/${reservationId}`);
  return cancelReservationResponseSchema.parse(res.data);
};

export const listFines = async (params: FineQuery = {}) => {
  const res = await api.get('/library/fines', { params: cleanParams(params) });
  return finesResponseSchema.parse(res.data);
};

export const listMyFines = async (params: FineQuery = {}) => {
  const res = await api.get('/library/me/fines', {
    params: cleanParams(params),
  });
  return finesResponseSchema.parse(res.data);
};

export const payFine = async (fineId: string, note?: string) => {
  const res = await api.post(
    `/library/fines/${fineId}/pay`,
    note?.trim() ? { note: note.trim() } : {},
  );
  return fineSchema.parse(res.data);
};

export const waiveFine = async (fineId: string, note: string) => {
  const res = await api.post(`/library/fines/${fineId}/waive`, { note });
  return fineSchema.parse(res.data);
};

export const setLibrarian = async (userId: string, isLibrarian: boolean) => {
  const res = await api.patch(`/library/librarians/${userId}`, { isLibrarian });
  return setLibrarianResponseSchema.parse(res.data);
};
