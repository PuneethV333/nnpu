import { z } from 'zod';
import { RoleSchema } from './auth';

/**
 * Library API schemas.
 *
 * Money in the library module is WHOLE RUPEES (not paise like fees). Dates that
 * are calendar days — `dueDate`, `acquiredAt` — are kept as strings so they are
 * never re-projected through a device timezone: the backend stores/writes them
 * as Asia/Kolkata calendar dates and sends them as ISO strings.
 */

export const bookCopyStatusSchema = z.enum([
  'Available',
  'Issued',
  'OnHold',
  'Lost',
  'Damaged',
  'Withdrawn',
]);
export type BookCopyStatus = z.infer<typeof bookCopyStatusSchema>;

export const reservationStatusSchema = z.enum([
  'Waiting',
  'Ready',
  'Fulfilled',
  'Cancelled',
  'Expired',
]);
export type ReservationStatus = z.infer<typeof reservationStatusSchema>;

export const fineReasonSchema = z.enum(['Overdue', 'Lost', 'Damage']);
export type FineReason = z.infer<typeof fineReasonSchema>;

export const fineStatusSchema = z.enum(['Pending', 'Paid', 'Waived']);
export type FineStatus = z.infer<typeof fineStatusSchema>;

const timestamp = z.coerce.date();
/** A UTC-midnight ISO timestamp representing a calendar day. Kept as text. */
const calendarDate = z.string();

export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: timestamp,
  updatedAt: timestamp,
  _count: z.object({ books: z.number() }).optional(),
});
export type BookCategory = z.infer<typeof categorySchema>;
export const categoryArraySchema = z.array(categorySchema);

export const bookSchema = z.object({
  id: z.string(),
  categoryId: z.string().nullable(),
  title: z.string(),
  authors: z.array(z.string()),
  isbn: z.string().nullable(),
  publisher: z.string().nullable(),
  edition: z.string().nullable(),
  language: z.string().nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
  category: categorySchema.nullable().optional(),
  availableCopies: z.number().optional(),
  totalCopies: z.number().optional(),
});
export type Book = z.infer<typeof bookSchema>;

export const bookSearchResultSchema = z.object({
  items: z.array(bookSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});
export type BookSearchResult = z.infer<typeof bookSearchResultSchema>;

export const bookCopySchema = z.object({
  id: z.string(),
  bookId: z.string(),
  accessionNumber: z.string(),
  status: bookCopyStatusSchema,
  shelf: z.string().nullable(),
  price: z.number().nullable(),
  acquiredAt: calendarDate.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type BookCopy = z.infer<typeof bookCopySchema>;
export const bookCopyArraySchema = z.array(bookCopySchema);

export const libraryPolicySchema = z.object({
  id: z.string(),
  role: RoleSchema,
  maxBooks: z.number(),
  loanDays: z.number(),
  maxRenewals: z.number(),
  finePerDay: z.number(),
  holdDays: z.number(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type LibraryPolicy = z.infer<typeof libraryPolicySchema>;
export const libraryPolicyArraySchema = z.array(libraryPolicySchema);

export const personNameSchema = z.object({
  id: z.string(),
  details: z
    .object({
      name: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
    })
    .nullable(),
});
export type PersonName = z.infer<typeof personNameSchema>;

export const loanSchema = z.object({
  id: z.string(),
  copyId: z.string(),
  borrowerId: z.string(),
  issuedById: z.string(),
  returnedToId: z.string().nullable(),
  issuedAt: timestamp,
  dueDate: calendarDate,
  returnedAt: timestamp.nullable(),
  renewCount: z.number(),
  lastReminderOn: calendarDate.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
  copy: z.object({
    id: z.string(),
    accessionNumber: z.string(),
    status: bookCopyStatusSchema,
    book: z.object({
      id: z.string(),
      title: z.string(),
      authors: z.array(z.string()),
      isbn: z.string().nullable(),
    }),
  }),
  borrower: z.object({
    id: z.string(),
    role: RoleSchema,
    details: z
      .object({
        name: z.string().nullable().optional(),
        email: z.string().nullable().optional(),
      })
      .nullable(),
  }),
  issuedBy: personNameSchema,
  returnedTo: personNameSchema.nullable(),
  isOverdue: z.boolean(),
  daysOverdue: z.number(),
  accruedFine: z.number(),
});
export type BookLoan = z.infer<typeof loanSchema>;
export const loanArraySchema = z.array(loanSchema);

export const reservationSchema = z.object({
  id: z.string(),
  bookId: z.string(),
  userId: z.string(),
  copyId: z.string().nullable().optional(),
  status: reservationStatusSchema,
  expiresAt: timestamp.nullable().optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
  book: z.object({
    id: z.string(),
    title: z.string(),
    authors: z.array(z.string()),
    isbn: z.string().nullable().optional(),
  }),
  copy: z
    .object({
      id: z.string(),
      accessionNumber: z.string(),
      status: bookCopyStatusSchema,
    })
    .nullable()
    .optional(),
});
export type BookReservation = z.infer<typeof reservationSchema>;
export const reservationArraySchema = z.array(reservationSchema);

export const fineSchema = z.object({
  id: z.string(),
  loanId: z.string(),
  userId: z.string(),
  reason: fineReasonSchema,
  amount: z.number(),
  status: fineStatusSchema,
  settledById: z.string().nullable(),
  settledAt: timestamp.nullable(),
  note: z.string().nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
  user: z.object({
    id: z.string(),
    role: RoleSchema,
    details: z
      .object({
        name: z.string().nullable().optional(),
        email: z.string().nullable().optional(),
      })
      .nullable(),
  }),
  settledBy: personNameSchema.nullable(),
  loan: z.object({
    id: z.string(),
    dueDate: calendarDate,
    returnedAt: timestamp.nullable(),
    copy: z.object({
      id: z.string(),
      accessionNumber: z.string(),
      book: z.object({
        id: z.string(),
        title: z.string(),
      }),
    }),
  }),
});
export type LibraryFine = z.infer<typeof fineSchema>;

export const finesResponseSchema = z.object({
  items: z.array(fineSchema),
  totalDue: z.number(),
});
export type FinesResponse = z.infer<typeof finesResponseSchema>;

export const deleteResponseSchema = z.object({
  id: z.string(),
  deleted: z.literal(true),
});
export type DeleteResponse = z.infer<typeof deleteResponseSchema>;

export const cancelReservationResponseSchema = z.object({
  id: z.string(),
  status: z.literal('Cancelled'),
});
export type CancelReservationResponse = z.infer<
  typeof cancelReservationResponseSchema
>;

export const setLibrarianResponseSchema = z.object({
  userId: z.string(),
  isLibrarian: z.boolean(),
});
export type SetLibrarianResponse = z.infer<typeof setLibrarianResponseSchema>;

export const borrowerSchema = z.object({
  userId: z.string(),
  authId: z.string().nullable(),
  name: z.string().nullable(),
  role: z.enum(['Student', 'Teacher']),
  section: z
    .object({
      id: z.string(),
      name: z.string(),
      className: z.string(),
      academicYearLabel: z.string(),
    })
    .nullable(),
});
export type Borrower = z.infer<typeof borrowerSchema>;

export const borrowerSearchResultSchema = z.object({
  items: z.array(borrowerSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});
export type BorrowerSearchResult = z.infer<typeof borrowerSearchResultSchema>;

// ───────────────────────────── request bodies ─────────────────────────────

export type BorrowerSearchParams = {
  search?: string;
  page?: number;
};

export type BookSearchParams = {
  search?: string;
  title?: string;
  author?: string;
  isbn?: string;
  categoryId?: string;
  page?: number;
  pageSize?: number;
};

export type CreateCategoryBody = { name: string };
export type UpdateCategoryBody = { name: string };

export type CreateBookBody = {
  title: string;
  authors: string[];
  isbn?: string;
  publisher?: string;
  edition?: string;
  language?: string;
  categoryId?: string | null;
};

export type UpdateBookBody = Partial<{
  title: string;
  authors: string[];
  isbn: string | null;
  publisher: string | null;
  edition: string | null;
  language: string | null;
  categoryId: string | null;
}>;

export type CreateBookCopyBody = {
  accessionNumber: string;
  shelf?: string;
  price?: number;
  acquiredAt?: string;
};

export type UpdateBookCopyBody = Partial<{
  accessionNumber: string;
  shelf: string | null;
  price: number | null;
  acquiredAt: string | null;
  status: Exclude<BookCopyStatus, 'Issued' | 'OnHold'>;
}>;

export type CreatePolicyBody = {
  role: 'Student' | 'Teacher' | 'Admin';
  maxBooks: number;
  loanDays: number;
  maxRenewals?: number;
  finePerDay?: number;
  holdDays?: number;
};

export type UpdatePolicyBody = Partial<{
  role: 'Student' | 'Teacher' | 'Admin';
  maxBooks: number;
  loanDays: number;
  maxRenewals: number;
  finePerDay: number;
  holdDays: number;
}>;

export type LoanQuery = {
  borrowerId?: string;
  active?: boolean;
  overdue?: boolean;
};

export type MyLoanQuery = {
  active?: boolean;
  overdue?: boolean;
};

export type FineQuery = {
  userId?: string;
  status?: FineStatus;
  reason?: FineReason;
  loanId?: string;
};
