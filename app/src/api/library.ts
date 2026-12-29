import { api } from './client';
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
} from '@/src/types/library';

const cleanParams = (params: object): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );

export const searchBooks = async (params: BookSearchParams) =>
  bookSearchResultSchema.parse(
    (await api.get('/library/books', { params: cleanParams(params) })).data,
  );

export const searchBorrowers = async (params: BorrowerSearchParams) =>
  borrowerSearchResultSchema.parse(
    (await api.get('/library/borrowers', { params: cleanParams(params) })).data,
  );

export const getBook = async (id: string) =>
  bookSchema.parse((await api.get(`/library/books/${id}`)).data);

export const createBook = async (body: CreateBookBody) =>
  bookSchema.parse((await api.post('/library/books', body)).data);

export const updateBook = async (id: string, body: UpdateBookBody) =>
  bookSchema.parse((await api.patch(`/library/books/${id}`, body)).data);

export const deleteBook = async (id: string) =>
  deleteResponseSchema.parse((await api.delete(`/library/books/${id}`)).data);

export const listCategories = async () =>
  categoryArraySchema.parse((await api.get('/library/categories')).data);

export const createCategory = async (body: CreateCategoryBody) =>
  categorySchema.parse((await api.post('/library/categories', body)).data);

export const updateCategory = async (id: string, body: UpdateCategoryBody) =>
  categorySchema.parse(
    (await api.patch(`/library/categories/${id}`, body)).data,
  );

export const deleteCategory = async (id: string) =>
  deleteResponseSchema.parse(
    (await api.delete(`/library/categories/${id}`)).data,
  );

export const listCopies = async (bookId: string) =>
  bookCopyArraySchema.parse(
    (await api.get(`/library/books/${bookId}/copies`)).data,
  );

export const createCopy = async (bookId: string, body: CreateBookCopyBody) =>
  bookCopySchema.parse(
    (await api.post(`/library/books/${bookId}/copies`, body)).data,
  );

export const updateCopy = async (
  bookId: string,
  copyId: string,
  body: UpdateBookCopyBody,
) =>
  bookCopySchema.parse(
    (await api.patch(`/library/books/${bookId}/copies/${copyId}`, body)).data,
  );

export const deleteCopy = async (bookId: string, copyId: string) =>
  deleteResponseSchema.parse(
    (await api.delete(`/library/books/${bookId}/copies/${copyId}`)).data,
  );

export const listPolicies = async () =>
  libraryPolicyArraySchema.parse((await api.get('/library/policies')).data);

export const createPolicy = async (body: CreatePolicyBody) =>
  libraryPolicySchema.parse((await api.post('/library/policies', body)).data);

export const updatePolicy = async (id: string, body: UpdatePolicyBody) =>
  libraryPolicySchema.parse(
    (await api.patch(`/library/policies/${id}`, body)).data,
  );

export const deletePolicy = async (id: string) =>
  deleteResponseSchema.parse(
    (await api.delete(`/library/policies/${id}`)).data,
  );

export const issueLoan = async (body: {
  accessionNumber: string;
  borrowerId: string;
}) => loanSchema.parse((await api.post('/library/loans', body)).data);

export const listLoans = async (params: LoanQuery = {}) =>
  loanArraySchema.parse(
    (await api.get('/library/loans', { params: cleanParams(params) })).data,
  );

export const listMyLoans = async (params: MyLoanQuery = {}) =>
  loanArraySchema.parse(
    (await api.get('/library/me/loans', { params: cleanParams(params) })).data,
  );

export const returnLoan = async (
  loanId: string,
  body: { damageAmount?: number; damageNote?: string },
) =>
  loanSchema.parse(
    (await api.post(`/library/loans/${loanId}/return`, body)).data,
  );

export const renewLoan = async (loanId: string) =>
  loanSchema.parse((await api.post(`/library/loans/${loanId}/renew`)).data);

export const markLoanLost = async (
  loanId: string,
  body: { amount?: number; note?: string },
) =>
  loanSchema.parse(
    (await api.post(`/library/loans/${loanId}/lost`, body)).data,
  );

export const createReservation = async (bookId: string) =>
  reservationSchema.parse(
    (await api.post('/library/reservations', { bookId })).data,
  );

export const listMyReservations = async () =>
  reservationArraySchema.parse(
    (await api.get('/library/me/reservations')).data,
  );

export const cancelReservation = async (reservationId: string) =>
  cancelReservationResponseSchema.parse(
    (await api.delete(`/library/reservations/${reservationId}`)).data,
  );

export const listFines = async (params: FineQuery = {}) =>
  finesResponseSchema.parse(
    (await api.get('/library/fines', { params: cleanParams(params) })).data,
  );

export const listMyFines = async (params: FineQuery = {}) =>
  finesResponseSchema.parse(
    (await api.get('/library/me/fines', { params: cleanParams(params) })).data,
  );

export const payFine = async (fineId: string, note?: string) =>
  fineSchema.parse(
    (
      await api.post(
        `/library/fines/${fineId}/pay`,
        note?.trim() ? { note: note.trim() } : {},
      )
    ).data,
  );

export const waiveFine = async (fineId: string, note: string) =>
  fineSchema.parse(
    (await api.post(`/library/fines/${fineId}/waive`, { note })).data,
  );

export const setLibrarian = async (userId: string, isLibrarian: boolean) =>
  setLibrarianResponseSchema.parse(
    (await api.patch(`/library/librarians/${userId}`, { isLibrarian })).data,
  );
