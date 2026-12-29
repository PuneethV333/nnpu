import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  BookCopyStatus,
  FineReason,
  NotificationType,
  Prisma,
  Role,
} from '@/generated/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';
import { ProfileRedisService } from '@/redis/redis.service';
import type { UserRef } from '@/auth/types/auth-user.type';
import { resolveAuthIdentity } from '@/common/utils/auth-identity.util';
import { profileCacheKey } from '@/common/utils/cache-keys';
import {
  addLibraryDays,
  diffLibraryDays,
  formatLibraryDate,
  holdExpiresAt,
  holdExpiryDate,
  isLibraryOverdue,
  libraryDaysOverdue,
  libraryToday,
  parseLibraryDate,
} from './library-date.util';
import type {
  BookQueryDto,
  BorrowerQueryDto,
  CreateBookCopyDto,
  CreateBookDto,
  CreateCategoryDto,
  CreateLibraryPolicyDto,
  CreateLoanDto,
  CreateReservationDto,
  FineQueryDto,
  LoanQueryDto,
  MarkLoanLostDto,
  MyLoanQueryDto,
  ReturnLoanDto,
  SetLibrarianDto,
  UpdateBookCopyDto,
  UpdateBookDto,
  UpdateCategoryDto,
  UpdateLibraryPolicyDto,
} from './dto';

const loanInclude = {
  copy: {
    select: {
      id: true,
      accessionNumber: true,
      status: true,
      book: {
        select: {
          id: true,
          title: true,
          authors: true,
          isbn: true,
        },
      },
    },
  },
  borrower: {
    select: {
      id: true,
      role: true,
      details: { select: { name: true, email: true } },
    },
  },
  issuedBy: {
    select: { id: true, details: { select: { name: true } } },
  },
  returnedTo: {
    select: { id: true, details: { select: { name: true } } },
  },
} satisfies Prisma.BookLoanInclude;

type LoanWithRelations = Prisma.BookLoanGetPayload<{
  include: typeof loanInclude;
}>;

const fineInclude = {
  user: {
    select: {
      id: true,
      role: true,
      details: { select: { name: true, email: true } },
    },
  },
  settledBy: {
    select: { id: true, details: { select: { name: true } } },
  },
  loan: {
    select: {
      id: true,
      dueDate: true,
      returnedAt: true,
      copy: {
        select: {
          id: true,
          accessionNumber: true,
          book: { select: { id: true, title: true } },
        },
      },
    },
  },
} satisfies Prisma.LibraryFineInclude;

type ReadyHoldInfo = {
  reservationId: string;
  userId: string;
  bookId: string;
  bookTitle: string;
  expiresAt: Date;
};

type ActingUser = {
  userId: string;
  role: Role;
};

@Injectable()
export class LibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly notifications: NotificationService,
    private readonly profileRedis: ProfileRedisService,
  ) {}

  // ───────────────────────────── helpers ─────────────────────────────

  private async resolveActingUser(userRef: UserRef): Promise<ActingUser> {
    // `resolveAuthIdentity` returns the DB-current role for both the
    // guard-enriched request user and a bare authId, so no second user query
    // is needed here. Staff eligibility itself is enforced by LibraryGuard.
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );
    return { userId: identity.userId, role: identity.role };
  }

  private async resolveUserId(userRef: UserRef): Promise<string> {
    const { userId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );
    return userId;
  }

  private isUniqueError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    );
  }

  private isForeignKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'P2003'
    );
  }

  /** Lock the book row first. Every flow that needs a borrower also locks Book before User. */
  private async lockBook(
    tx: Prisma.TransactionClient,
    bookId: string,
  ): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Book" WHERE "id" = ${bookId} FOR UPDATE
    `;
    if (rows.length === 0) {
      throw new NotFoundException('Book not found');
    }
  }

  /** Must be called after lockBook when a transaction touches both. */
  private async lockUser(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<{ id: string; role: Role; isActive: boolean } | null> {
    const rows = await tx.$queryRaw<
      Array<{ id: string; role: Role; isActive: boolean }>
    >`
      SELECT "id", "role", "isActive" FROM "User" WHERE "id" = ${userId} FOR UPDATE
    `;
    return rows[0] ?? null;
  }

  private async notify(
    userIds: string[],
    type: NotificationType,
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<void> {
    try {
      await this.notifications.notifyUsers(userIds, type, title, body, data);
    } catch (err) {
      // Notifications must never turn a committed library operation into an error.
      this.logger.warn(
        `[library] notification failed type=${type}: ${String(err)}`,
      );
    }
  }

  private async notifyReadyHolds(holds: ReadyHoldInfo[]): Promise<void> {
    for (const hold of holds) {
      const until = holdExpiryDate(hold.expiresAt);
      await this.notify(
        [hold.userId],
        NotificationType.BookReservationReady,
        'Book ready for pickup',
        `"${hold.bookTitle}" is being held for you until ${until}.`,
        {
          reservationId: hold.reservationId,
          bookId: hold.bookId,
        },
      );
    }
  }

  private async notifyFineAdded(
    userId: string,
    loanId: string,
    reason: FineReason,
    amount: number,
  ): Promise<void> {
    await this.notify(
      [userId],
      NotificationType.LibraryFineAdded,
      'Library fine added',
      `A library fine of ₹${amount} was added (${reason.toLowerCase()}).`,
      { loanId },
    );
  }

  /**
   * Frees a copy and gives it to the oldest `Waiting` reservation on the book,
   * or marks it `Available` when nobody is waiting. Runs inside the caller's
   * transaction, which must already hold the Book row lock.
   */
  private async assignFreeCopy(
    tx: Prisma.TransactionClient,
    params: {
      copyId: string;
      bookId: string;
      fromStatus: BookCopyStatus;
      now: Date;
    },
  ): Promise<ReadyHoldInfo | null> {
    const next = await tx.bookReservation.findFirst({
      where: { bookId: params.bookId, status: 'Waiting' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        user: { select: { role: true } },
        book: { select: { title: true } },
      },
    });

    if (!next) {
      const updated = await tx.bookCopy.updateMany({
        where: { id: params.copyId, status: params.fromStatus },
        data: { status: 'Available' },
      });
      if (updated.count !== 1) {
        throw new ConflictException('Copy is no longer in the expected state');
      }
      return null;
    }

    // Keep the global lock order Book -> User for the reservation's owner too.
    await this.lockUser(tx, next.userId);

    const policy = await tx.libraryPolicy.findUnique({
      where: { role: next.user.role },
      select: { holdDays: true },
    });
    const holdDays = policy?.holdDays ?? 2;
    const expiresAt = holdExpiresAt(libraryToday(params.now), holdDays);

    const copyUpdated = await tx.bookCopy.updateMany({
      where: { id: params.copyId, status: params.fromStatus },
      data: { status: 'OnHold' },
    });
    if (copyUpdated.count !== 1) {
      throw new ConflictException('Copy is no longer in the expected state');
    }

    const reservationUpdated = await tx.bookReservation.updateMany({
      where: { id: next.id, status: 'Waiting' },
      data: { status: 'Ready', copyId: params.copyId, expiresAt },
    });
    if (reservationUpdated.count !== 1) {
      throw new ConflictException('Reservation is no longer waiting');
    }

    return {
      reservationId: next.id,
      userId: next.userId,
      bookId: params.bookId,
      bookTitle: next.book.title,
      expiresAt,
    };
  }

  private async policyFineMap(): Promise<Map<Role, number>> {
    const policies = await this.prisma.libraryPolicy.findMany({
      select: { role: true, finePerDay: true },
    });
    return new Map(policies.map((p) => [p.role, p.finePerDay]));
  }

  private toLoanView(
    loan: LoanWithRelations,
    policies: Map<Role, number>,
    now: Date,
  ) {
    const overdue =
      loan.returnedAt === null && isLibraryOverdue(loan.dueDate, now);
    const daysOverdue = overdue ? libraryDaysOverdue(loan.dueDate, now) : 0;
    const finePerDay = policies.get(loan.borrower.role) ?? 0;
    return {
      ...loan,
      isOverdue: overdue,
      daysOverdue,
      accruedFine: overdue ? daysOverdue * finePerDay : 0,
    };
  }

  private async loadLoanView(loanId: string, now: Date) {
    const [loan, policies] = await Promise.all([
      this.prisma.bookLoan.findUnique({
        where: { id: loanId },
        include: loanInclude,
      }),
      this.policyFineMap(),
    ]);
    if (!loan) throw new NotFoundException('Loan not found');
    return this.toLoanView(loan, policies, now);
  }

  // ─────────────────────── librarians / staff ───────────────────────

  async setLibrarian(
    userId: string,
    dto: SetLibrarianDto,
  ): Promise<{ userId: string; isLibrarian: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        isActive: true,
        auth: { select: { authId: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.role !== 'Teacher' || !user.isActive) {
      throw new BadRequestException(
        'Only an active teacher can be made a librarian',
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { isLibrarian: dto.isLibrarian },
    });

    if (user.auth) {
      await this.profileRedis.del(profileCacheKey(user.auth.authId));
    }

    return { userId, isLibrarian: dto.isLibrarian };
  }

  // ─────────────────────────── borrowers ───────────────────────────

  async listBorrowers(query: BorrowerQueryDto) {
    const page = query.page ?? 1;
    const pageSize = 20;
    const search = query.search?.trim();
    const where: Prisma.UserWhereInput = {
      role: { in: ['Student', 'Teacher'] },
      isActive: true,
      ...(search
        ? {
            OR: [
              {
                details: {
                  name: { contains: search, mode: 'insensitive' },
                },
              },
              {
                auth: {
                  authId: { contains: search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          role: true,
          details: { select: { name: true } },
          auth: { select: { authId: true } },
          section: {
            select: {
              id: true,
              name: true,
              class: { select: { name: true } },
              academicYear: { select: { label: true } },
            },
          },
        },
        orderBy: [
          { details: { name: 'asc' } },
          { auth: { authId: 'asc' } },
          { id: 'asc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: users.map((user) => ({
        userId: user.id,
        authId: user.auth?.authId ?? null,
        name: user.details?.name ?? null,
        role: user.role,
        section: user.section
          ? {
              id: user.section.id,
              name: user.section.name,
              className: user.section.class.name,
              academicYearLabel: user.section.academicYear.label,
            }
          : null,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  // ─────────────────────────── categories ───────────────────────────

  async listCategories() {
    return this.prisma.bookCategory.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { books: true } } },
    });
  }

  async getCategory(id: string) {
    const category = await this.prisma.bookCategory.findUnique({
      where: { id },
      include: { _count: { select: { books: true } } },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async createCategory(dto: CreateCategoryDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Category name is required');
    try {
      return await this.prisma.bookCategory.create({ data: { name } });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Category name already exists');
      }
      throw err;
    }
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Category name is required');
    const existing = await this.prisma.bookCategory.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Category not found');
    try {
      return await this.prisma.bookCategory.update({
        where: { id },
        data: { name },
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Category name already exists');
      }
      throw err;
    }
  }

  async deleteCategory(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.bookCategory.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new NotFoundException('Category not found');
      await tx.book.updateMany({
        where: { categoryId: id },
        data: { categoryId: null },
      });
      await tx.bookCategory.delete({ where: { id } });
      return { id, deleted: true };
    });
  }

  // ───────────────────────────── books ─────────────────────────────

  async searchBooks(query: BookQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const conditions: Prisma.Sql[] = [];

    if (query.search?.trim()) {
      const like = `%${query.search.trim()}%`;
      conditions.push(Prisma.sql`(
        b."title" ILIKE ${like}
        OR COALESCE(b."isbn", '') ILIKE ${like}
        OR EXISTS (
          SELECT 1 FROM unnest(b."authors") AS author
          WHERE author ILIKE ${like}
        )
      )`);
    }
    if (query.title?.trim()) {
      conditions.push(Prisma.sql`b."title" ILIKE ${`%${query.title.trim()}%`}`);
    }
    if (query.author?.trim()) {
      conditions.push(Prisma.sql`EXISTS (
        SELECT 1 FROM unnest(b."authors") AS author
        WHERE author ILIKE ${`%${query.author.trim()}%`}
      )`);
    }
    if (query.isbn?.trim()) {
      conditions.push(
        Prisma.sql`COALESCE(b."isbn", '') ILIKE ${`%${query.isbn.trim()}%`}`,
      );
    }
    if (query.categoryId) {
      conditions.push(Prisma.sql`b."categoryId" = ${query.categoryId}`);
    }

    const whereSql =
      conditions.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
        : Prisma.empty;

    const offset = (page - 1) * pageSize;
    const [countRows, pagedRows] = await Promise.all([
      this.prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
        SELECT COUNT(*)::int AS "total" FROM "Book" b
        ${whereSql}
      `),
      this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT b."id" FROM "Book" b
        ${whereSql}
        ORDER BY b."title" ASC, b."id" ASC
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);
    const total = countRows[0]?.total ?? 0;
    const pagedIds = pagedRows.map((row) => row.id);

    if (pagedIds.length === 0) {
      return {
        items: [],
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      };
    }

    const [books, copyCounts] = await Promise.all([
      this.prisma.book.findMany({
        where: { id: { in: pagedIds } },
        include: { category: true },
      }),
      this.prisma.bookCopy.groupBy({
        by: ['bookId'],
        where: { bookId: { in: pagedIds }, status: 'Available' },
        _count: { _all: true },
      }),
    ]);
    const byId = new Map(books.map((book) => [book.id, book]));
    const availableByBook = new Map(
      copyCounts.map((row) => [row.bookId, row._count._all]),
    );

    return {
      items: pagedIds
        .map((id) => byId.get(id))
        .filter((book): book is NonNullable<typeof book> => Boolean(book))
        .map((book) => ({
          ...book,
          availableCopies: availableByBook.get(book.id) ?? 0,
        })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getBook(id: string) {
    const book = await this.prisma.book.findUnique({
      where: { id },
      include: {
        category: true,
        _count: { select: { copies: true } },
      },
    });
    if (!book) throw new NotFoundException('Book not found');
    const availableCopies = await this.prisma.bookCopy.count({
      where: { bookId: id, status: 'Available' },
    });
    const { _count, ...rest } = book;
    return {
      ...rest,
      totalCopies: _count.copies,
      availableCopies,
    };
  }

  async createBook(dto: CreateBookDto) {
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Title is required');
    const authors = dto.authors.map((a) => a.trim()).filter(Boolean);
    if (authors.length === 0) {
      throw new BadRequestException('At least one author is required');
    }
    if (dto.categoryId) {
      const category = await this.prisma.bookCategory.findUnique({
        where: { id: dto.categoryId },
        select: { id: true },
      });
      if (!category) throw new NotFoundException('Category not found');
    }

    try {
      return await this.prisma.book.create({
        data: {
          title,
          authors,
          isbn: dto.isbn?.trim() || null,
          publisher: dto.publisher?.trim() || null,
          edition: dto.edition?.trim() || null,
          language: dto.language?.trim() || null,
          categoryId: dto.categoryId ?? null,
        },
        include: { category: true },
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('A book with this ISBN already exists');
      }
      throw err;
    }
  }

  async updateBook(id: string, dto: UpdateBookDto) {
    const existing = await this.prisma.book.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Book not found');
    if (dto.categoryId) {
      const category = await this.prisma.bookCategory.findUnique({
        where: { id: dto.categoryId },
        select: { id: true },
      });
      if (!category) throw new NotFoundException('Category not found');
    }

    const data: Prisma.BookUncheckedUpdateInput = {};
    if (dto.title !== undefined) {
      const title = dto.title.trim();
      if (!title) throw new BadRequestException('Title is required');
      data.title = title;
    }
    if (dto.authors !== undefined) {
      const authors = dto.authors.map((a) => a.trim()).filter(Boolean);
      if (authors.length === 0) {
        throw new BadRequestException('At least one author is required');
      }
      data.authors = authors;
    }
    if (dto.isbn !== undefined) data.isbn = dto.isbn?.trim() || null;
    if (dto.publisher !== undefined) {
      data.publisher = dto.publisher?.trim() || null;
    }
    if (dto.edition !== undefined) data.edition = dto.edition?.trim() || null;
    if (dto.language !== undefined) {
      data.language = dto.language?.trim() || null;
    }
    if (dto.categoryId !== undefined) data.categoryId = dto.categoryId;

    try {
      return await this.prisma.book.update({
        where: { id },
        data,
        include: { category: true },
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('A book with this ISBN already exists');
      }
      throw err;
    }
  }

  async deleteBook(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.book.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new NotFoundException('Book not found');
      const [copyCount, reservationCount] = await Promise.all([
        tx.bookCopy.count({ where: { bookId: id } }),
        tx.bookReservation.count({ where: { bookId: id } }),
      ]);
      if (copyCount > 0 || reservationCount > 0) {
        throw new ConflictException(
          'Cannot delete a book that has copies or reservations',
        );
      }
      await tx.book.delete({ where: { id } });
      return { id, deleted: true };
    });
  }

  // ───────────────────────────── copies ─────────────────────────────

  async listCopies(bookId: string) {
    const book = await this.prisma.book.findUnique({
      where: { id: bookId },
      select: { id: true },
    });
    if (!book) throw new NotFoundException('Book not found');
    return this.prisma.bookCopy.findMany({
      where: { bookId },
      orderBy: { accessionNumber: 'asc' },
    });
  }

  async createCopy(bookId: string, dto: CreateBookCopyDto, now = new Date()) {
    const accessionNumber = dto.accessionNumber.trim();
    if (!accessionNumber) {
      throw new BadRequestException('Accession number is required');
    }
    let hold: ReadyHoldInfo | null = null;
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        await this.lockBook(tx, bookId);
        const copy = await tx.bookCopy.create({
          data: {
            bookId,
            accessionNumber,
            shelf: dto.shelf?.trim() || null,
            price: dto.price ?? null,
            acquiredAt: dto.acquiredAt
              ? parseLibraryDate(dto.acquiredAt)
              : null,
            status: 'Available',
          },
        });
        hold = await this.assignFreeCopy(tx, {
          copyId: copy.id,
          bookId,
          fromStatus: 'Available',
          now,
        });
        const refreshed = await tx.bookCopy.findUnique({
          where: { id: copy.id },
        });
        return refreshed ?? copy;
      });
      await this.notifyReadyHolds(hold ? [hold] : []);
      return result;
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Accession number already exists');
      }
      throw err;
    }
  }

  async updateCopy(
    bookId: string,
    copyId: string,
    dto: UpdateBookCopyDto,
    now = new Date(),
  ) {
    let hold: ReadyHoldInfo | null = null;
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        await this.lockBook(tx, bookId);
        const copy = await tx.bookCopy.findFirst({
          where: { id: copyId, bookId },
        });
        if (!copy) throw new NotFoundException('Copy not found');

        const scalarData: Prisma.BookCopyUpdateManyMutationInput = {};
        if (dto.accessionNumber !== undefined) {
          const accessionNumber = dto.accessionNumber.trim();
          if (!accessionNumber) {
            throw new BadRequestException('Accession number is required');
          }
          scalarData.accessionNumber = accessionNumber;
        }
        if (dto.shelf !== undefined) {
          scalarData.shelf = dto.shelf?.trim() || null;
        }
        if (dto.price !== undefined) scalarData.price = dto.price;
        if (dto.acquiredAt !== undefined) {
          scalarData.acquiredAt = dto.acquiredAt
            ? parseLibraryDate(dto.acquiredAt)
            : null;
        }

        const target = dto.status;
        if (target === undefined) {
          if (Object.keys(scalarData).length > 0) {
            const updated = await tx.bookCopy.updateMany({
              where: { id: copyId, bookId },
              data: scalarData,
            });
            if (updated.count !== 1) {
              throw new ConflictException('Copy changed concurrently');
            }
          }
          return tx.bookCopy.findUnique({ where: { id: copyId } });
        }

        if (target === 'Issued' || target === 'OnHold') {
          throw new BadRequestException(
            'Issued and OnHold statuses are managed by loan and reservation flows',
          );
        }
        if (copy.status === 'Issued' || copy.status === 'OnHold') {
          throw new ConflictException(
            'Cannot change the status of an issued or held copy',
          );
        }

        if (target === 'Available' && copy.status !== 'Available') {
          hold = await this.assignFreeCopy(tx, {
            copyId,
            bookId,
            fromStatus: copy.status,
            now,
          });
          if (Object.keys(scalarData).length > 0) {
            const updated = await tx.bookCopy.updateMany({
              where: { id: copyId, bookId },
              data: scalarData,
            });
            if (updated.count !== 1) {
              throw new ConflictException('Copy changed concurrently');
            }
          }
        } else {
          const updated = await tx.bookCopy.updateMany({
            where: { id: copyId, bookId, status: copy.status },
            data: { ...scalarData, status: target },
          });
          if (updated.count !== 1) {
            throw new ConflictException('Copy changed concurrently');
          }
        }

        return tx.bookCopy.findUnique({ where: { id: copyId } });
      });
      await this.notifyReadyHolds(hold ? [hold] : []);
      return result;
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Accession number already exists');
      }
      throw err;
    }
  }

  async deleteCopy(bookId: string, copyId: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockBook(tx, bookId);
        const copy = await tx.bookCopy.findFirst({
          where: { id: copyId, bookId },
          select: { id: true },
        });
        if (!copy) throw new NotFoundException('Copy not found');

        const [loanCount, openHoldCount] = await Promise.all([
          tx.bookLoan.count({ where: { copyId } }),
          tx.bookReservation.count({
            where: { copyId, status: 'Ready' },
          }),
        ]);
        if (loanCount > 0) {
          throw new ConflictException(
            'Cannot delete a copy with loan history; withdraw it instead',
          );
        }
        if (openHoldCount > 0) {
          throw new ConflictException(
            'Cannot delete a copy that is being held for a reservation',
          );
        }
        await tx.bookCopy.delete({ where: { id: copyId } });
        return { id: copyId, deleted: true };
      });
    } catch (err) {
      if (this.isForeignKeyError(err)) {
        throw new ConflictException(
          'Cannot delete a copy that is referenced by other records',
        );
      }
      throw err;
    }
  }

  // ──────────────────────────── policies ────────────────────────────

  async listPolicies() {
    return this.prisma.libraryPolicy.findMany({
      orderBy: { role: 'asc' },
    });
  }

  async getPolicy(id: string) {
    const policy = await this.prisma.libraryPolicy.findUnique({
      where: { id },
    });
    if (!policy) throw new NotFoundException('Policy not found');
    return policy;
  }

  async createPolicy(dto: CreateLibraryPolicyDto) {
    try {
      return await this.prisma.libraryPolicy.create({
        data: {
          role: dto.role,
          maxBooks: dto.maxBooks,
          loanDays: dto.loanDays,
          maxRenewals: dto.maxRenewals ?? 1,
          finePerDay: dto.finePerDay ?? 0,
          holdDays: dto.holdDays ?? 2,
        },
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException(
          `A policy already exists for role ${dto.role}`,
        );
      }
      throw err;
    }
  }

  async updatePolicy(id: string, dto: UpdateLibraryPolicyDto) {
    const existing = await this.prisma.libraryPolicy.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Policy not found');

    const data: Prisma.LibraryPolicyUncheckedUpdateInput = {};
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.maxBooks !== undefined) data.maxBooks = dto.maxBooks;
    if (dto.loanDays !== undefined) data.loanDays = dto.loanDays;
    if (dto.maxRenewals !== undefined) data.maxRenewals = dto.maxRenewals;
    if (dto.finePerDay !== undefined) data.finePerDay = dto.finePerDay;
    if (dto.holdDays !== undefined) data.holdDays = dto.holdDays;

    try {
      return await this.prisma.libraryPolicy.update({
        where: { id },
        data,
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('A policy already exists for that role');
      }
      throw err;
    }
  }

  async deletePolicy(id: string) {
    const existing = await this.prisma.libraryPolicy.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Policy not found');
    await this.prisma.libraryPolicy.delete({ where: { id } });
    return { id, deleted: true };
  }

  // ───────────────────────────── loans ─────────────────────────────

  async issueLoan(dto: CreateLoanDto, userRef: UserRef, now = new Date()) {
    const actor = await this.resolveActingUser(userRef);
    if (actor.role !== 'Admin' && actor.userId === dto.borrowerId) {
      throw new ForbiddenException(
        'Librarians cannot issue books to themselves',
      );
    }

    let created: {
      loanId: string;
      title: string;
      dueDate: Date;
    };
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const initialCopy = await tx.bookCopy.findUnique({
          where: { accessionNumber: dto.accessionNumber.trim() },
          select: { id: true, bookId: true },
        });
        if (!initialCopy) throw new NotFoundException('Copy not found');

        // Lock order is always Book, then borrower User.
        await this.lockBook(tx, initialCopy.bookId);
        const borrower = await this.lockUser(tx, dto.borrowerId);
        if (!borrower) throw new NotFoundException('Borrower not found');

        const copy = await tx.bookCopy.findUnique({
          where: { id: initialCopy.id },
          select: {
            id: true,
            bookId: true,
            status: true,
            book: { select: { title: true } },
          },
        });
        if (!copy) throw new NotFoundException('Copy not found');

        if (!borrower.isActive) {
          throw new BadRequestException('Borrower account is not active');
        }

        if (copy.status !== 'Available' && copy.status !== 'OnHold') {
          throw new ConflictException(`Copy is not available (${copy.status})`);
        }

        let readyReservationId: string | null = null;
        if (copy.status === 'OnHold') {
          const reservation = await tx.bookReservation.findFirst({
            where: {
              copyId: copy.id,
              bookId: copy.bookId,
              userId: dto.borrowerId,
              status: 'Ready',
            },
            select: { id: true, expiresAt: true },
          });
          if (
            !reservation ||
            (reservation.expiresAt && reservation.expiresAt <= now)
          ) {
            throw new ConflictException(
              'This copy is on hold for another borrower',
            );
          }
          readyReservationId = reservation.id;
        }

        const policy = await tx.libraryPolicy.findUnique({
          where: { role: borrower.role },
        });
        if (!policy) {
          throw new BadRequestException(
            `No library policy is configured for role ${borrower.role}`,
          );
        }

        const activeLoans = await tx.bookLoan.count({
          where: { borrowerId: dto.borrowerId, returnedAt: null },
        });
        if (activeLoans >= policy.maxBooks) {
          throw new ConflictException(
            `Borrower has reached the limit of ${policy.maxBooks} active loans`,
          );
        }

        const pendingFines = await tx.libraryFine.count({
          where: { userId: dto.borrowerId, status: 'Pending' },
        });
        if (pendingFines > 0) {
          throw new ConflictException('Borrower has unpaid library fines');
        }

        const copyUpdated = await tx.bookCopy.updateMany({
          where: { id: copy.id, status: copy.status },
          data: { status: 'Issued' },
        });
        if (copyUpdated.count !== 1) {
          throw new ConflictException('Copy changed concurrently');
        }

        if (readyReservationId) {
          const fulfilled = await tx.bookReservation.updateMany({
            where: {
              id: readyReservationId,
              status: 'Ready',
              userId: dto.borrowerId,
              copyId: copy.id,
            },
            data: { status: 'Fulfilled' },
          });
          if (fulfilled.count !== 1) {
            throw new ConflictException(
              'Reservation changed concurrently; cannot fulfil hold',
            );
          }
        }

        const dueDate = addLibraryDays(libraryToday(now), policy.loanDays);
        const loan = await tx.bookLoan.create({
          data: {
            copyId: copy.id,
            borrowerId: dto.borrowerId,
            issuedById: actor.userId,
            issuedAt: now,
            dueDate,
          },
          select: { id: true, dueDate: true },
        });

        // Returned to the caller for the post-commit notification.
        return {
          loanId: loan.id,
          title: copy.book.title,
          dueDate: loan.dueDate,
        };
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('This copy already has an active loan');
      }
      throw err;
    }

    await this.notify(
      [dto.borrowerId],
      NotificationType.BookIssued,
      `Book issued: ${created.title}`,
      `Due on ${formatLibraryDate(created.dueDate)}.`,
      { loanId: created.loanId },
    );
    return this.loadLoanView(created.loanId, now);
  }

  async returnLoan(
    loanId: string,
    dto: ReturnLoanDto,
    userRef: UserRef,
    now = new Date(),
  ) {
    const actor = await this.resolveActingUser(userRef);
    const damageAmount = dto.damageAmount ?? 0;

    type ReturnResult = {
      loanId: string;
      borrowerId: string;
      bookTitle: string;
      fineNotices: Array<{ reason: FineReason; amount: number }>;
      hold: ReadyHoldInfo | null;
    };

    let result: ReturnResult;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const initial = await tx.bookLoan.findUnique({
          where: { id: loanId },
          select: {
            id: true,
            borrowerId: true,
            copy: { select: { id: true, bookId: true } },
          },
        });
        if (!initial) throw new NotFoundException('Loan not found');

        await this.lockBook(tx, initial.copy.bookId);
        const borrower = await this.lockUser(tx, initial.borrowerId);
        if (!borrower) throw new NotFoundException('Borrower not found');

        const loan = await tx.bookLoan.findUnique({
          where: { id: loanId },
          include: {
            copy: {
              select: {
                id: true,
                bookId: true,
                status: true,
                book: { select: { title: true } },
              },
            },
          },
        });
        if (!loan) throw new NotFoundException('Loan not found');
        if (loan.returnedAt) {
          throw new ConflictException('Loan has already been returned');
        }

        const closed = await tx.bookLoan.updateMany({
          where: { id: loanId, returnedAt: null },
          data: { returnedAt: now, returnedToId: actor.userId },
        });
        if (closed.count !== 1) {
          throw new ConflictException('Loan has already been returned');
        }

        const policy = await tx.libraryPolicy.findUnique({
          where: { role: borrower.role },
          select: { finePerDay: true },
        });
        const finePerDay = policy?.finePerDay ?? 0;
        const daysLate = libraryDaysOverdue(loan.dueDate, now);
        const fineNotices: Array<{ reason: FineReason; amount: number }> = [];

        if (daysLate > 0 && finePerDay > 0) {
          const amount = daysLate * finePerDay;
          await tx.libraryFine.create({
            data: {
              loanId,
              userId: loan.borrowerId,
              reason: 'Overdue',
              amount,
            },
          });
          fineNotices.push({ reason: 'Overdue', amount });
        }

        if (damageAmount > 0) {
          await tx.libraryFine.create({
            data: {
              loanId,
              userId: loan.borrowerId,
              reason: 'Damage',
              amount: damageAmount,
              note: dto.damageNote?.trim() || null,
            },
          });
          fineNotices.push({ reason: 'Damage', amount: damageAmount });
          const damaged = await tx.bookCopy.updateMany({
            where: { id: loan.copy.id, status: 'Issued' },
            data: { status: 'Damaged' },
          });
          if (damaged.count !== 1) {
            throw new ConflictException('Copy changed concurrently');
          }
          return {
            loanId,
            borrowerId: loan.borrowerId,
            bookTitle: loan.copy.book.title,
            fineNotices,
            hold: null,
          };
        }

        const hold = await this.assignFreeCopy(tx, {
          copyId: loan.copy.id,
          bookId: loan.copy.bookId,
          fromStatus: 'Issued',
          now,
        });

        return {
          loanId,
          borrowerId: loan.borrowerId,
          bookTitle: loan.copy.book.title,
          fineNotices,
          hold,
        };
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException(
          'A fine for this loan and reason already exists',
        );
      }
      throw err;
    }

    for (const fine of result.fineNotices) {
      await this.notifyFineAdded(
        result.borrowerId,
        result.loanId,
        fine.reason,
        fine.amount,
      );
    }
    if (result.hold) await this.notifyReadyHolds([result.hold]);
    return this.loadLoanView(loanId, now);
  }

  async renewLoan(loanId: string, now = new Date()) {
    try {
      await this.prisma.$transaction(async (tx) => {
        const initial = await tx.bookLoan.findUnique({
          where: { id: loanId },
          select: {
            id: true,
            borrowerId: true,
            copy: { select: { id: true, bookId: true } },
          },
        });
        if (!initial) throw new NotFoundException('Loan not found');

        await this.lockBook(tx, initial.copy.bookId);
        const borrower = await this.lockUser(tx, initial.borrowerId);
        if (!borrower) throw new NotFoundException('Borrower not found');

        const loan = await tx.bookLoan.findUnique({ where: { id: loanId } });
        if (!loan) throw new NotFoundException('Loan not found');
        if (loan.returnedAt) {
          throw new ConflictException('Loan has already been returned');
        }
        if (isLibraryOverdue(loan.dueDate, now)) {
          throw new BadRequestException('Overdue loans cannot be renewed');
        }

        const policy = await tx.libraryPolicy.findUnique({
          where: { role: borrower.role },
        });
        if (!policy) {
          throw new BadRequestException(
            `No library policy is configured for role ${borrower.role}`,
          );
        }
        if (loan.renewCount >= policy.maxRenewals) {
          throw new ConflictException(
            'Loan has reached the maximum number of renewals',
          );
        }

        const pendingFines = await tx.libraryFine.count({
          where: { userId: loan.borrowerId, status: 'Pending' },
        });
        if (pendingFines > 0) {
          throw new ConflictException('Borrower has unpaid library fines');
        }

        const waiting = await tx.bookReservation.count({
          where: { bookId: initial.copy.bookId, status: 'Waiting' },
        });
        if (waiting > 0) {
          throw new ConflictException(
            'A copy is requested by another borrower; this loan cannot be renewed',
          );
        }

        const dueDate = addLibraryDays(libraryToday(now), policy.loanDays);
        const renewed = await tx.bookLoan.updateMany({
          where: {
            id: loanId,
            returnedAt: null,
            renewCount: loan.renewCount,
          },
          data: {
            dueDate,
            renewCount: { increment: 1 },
          },
        });
        if (renewed.count !== 1) {
          throw new ConflictException('Loan changed concurrently');
        }
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Loan could not be renewed');
      }
      throw err;
    }
    return this.loadLoanView(loanId, now);
  }

  async markLoanLost(
    loanId: string,
    dto: MarkLoanLostDto,
    userRef: UserRef,
    now = new Date(),
  ) {
    const actor = await this.resolveActingUser(userRef);

    type LostResult = {
      borrowerId: string;
      fineNotices: Array<{ reason: FineReason; amount: number }>;
    };
    let result: LostResult;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const initial = await tx.bookLoan.findUnique({
          where: { id: loanId },
          select: {
            id: true,
            borrowerId: true,
            copy: { select: { id: true, bookId: true } },
          },
        });
        if (!initial) throw new NotFoundException('Loan not found');

        await this.lockBook(tx, initial.copy.bookId);
        const borrower = await this.lockUser(tx, initial.borrowerId);
        if (!borrower) throw new NotFoundException('Borrower not found');

        const loan = await tx.bookLoan.findUnique({
          where: { id: loanId },
          include: {
            copy: {
              select: {
                id: true,
                bookId: true,
                status: true,
                price: true,
              },
            },
          },
        });
        if (!loan) throw new NotFoundException('Loan not found');
        if (loan.returnedAt) {
          throw new ConflictException('Loan has already been closed');
        }

        const lostAmount = loan.copy.price ?? dto.amount;
        if (lostAmount === undefined || lostAmount === null) {
          throw new BadRequestException(
            'This copy has no recorded price; supply the lost amount',
          );
        }

        const closed = await tx.bookLoan.updateMany({
          where: { id: loanId, returnedAt: null },
          data: { returnedAt: now, returnedToId: actor.userId },
        });
        if (closed.count !== 1) {
          throw new ConflictException('Loan has already been closed');
        }

        const lostCopy = await tx.bookCopy.updateMany({
          where: { id: loan.copy.id, status: 'Issued' },
          data: { status: 'Lost' },
        });
        if (lostCopy.count !== 1) {
          throw new ConflictException('Copy changed concurrently');
        }

        const policy = await tx.libraryPolicy.findUnique({
          where: { role: borrower.role },
          select: { finePerDay: true },
        });
        const finePerDay = policy?.finePerDay ?? 0;
        const daysLate = libraryDaysOverdue(loan.dueDate, now);
        const fineNotices: Array<{ reason: FineReason; amount: number }> = [];

        if (daysLate > 0 && finePerDay > 0) {
          const amount = daysLate * finePerDay;
          await tx.libraryFine.create({
            data: {
              loanId,
              userId: loan.borrowerId,
              reason: 'Overdue',
              amount,
            },
          });
          fineNotices.push({ reason: 'Overdue', amount });
        }

        await tx.libraryFine.create({
          data: {
            loanId,
            userId: loan.borrowerId,
            reason: 'Lost',
            amount: lostAmount,
            note: dto.note?.trim() || null,
          },
        });
        fineNotices.push({ reason: 'Lost', amount: lostAmount });

        return { borrowerId: loan.borrowerId, fineNotices };
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException(
          'A fine for this loan and reason already exists',
        );
      }
      throw err;
    }

    for (const fine of result.fineNotices) {
      await this.notifyFineAdded(
        result.borrowerId,
        loanId,
        fine.reason,
        fine.amount,
      );
    }
    return this.loadLoanView(loanId, now);
  }

  async listLoans(query: LoanQueryDto, now = new Date()) {
    const today = libraryToday(now);
    const where: Prisma.BookLoanWhereInput = {};
    if (query.borrowerId) where.borrowerId = query.borrowerId;

    const and: Prisma.BookLoanWhereInput[] = [];
    if (query.active === true) and.push({ returnedAt: null });
    if (query.active === false) and.push({ returnedAt: { not: null } });
    if (query.overdue === true) {
      and.push({ returnedAt: null, dueDate: { lt: today } });
    }
    if (query.overdue === false) {
      and.push({
        OR: [{ returnedAt: { not: null } }, { dueDate: { gte: today } }],
      });
    }
    if (and.length > 0) where.AND = and;

    const [loans, policies] = await Promise.all([
      this.prisma.bookLoan.findMany({
        where,
        include: loanInclude,
        orderBy: { issuedAt: 'desc' },
      }),
      this.policyFineMap(),
    ]);
    return loans.map((loan) => this.toLoanView(loan, policies, now));
  }

  async listMyLoans(userRef: UserRef, query: MyLoanQueryDto, now = new Date()) {
    const userId = await this.resolveUserId(userRef);
    const today = libraryToday(now);
    const where: Prisma.BookLoanWhereInput = { borrowerId: userId };
    const and: Prisma.BookLoanWhereInput[] = [];
    if (query.active === true) and.push({ returnedAt: null });
    if (query.active === false) and.push({ returnedAt: { not: null } });
    if (query.overdue === true) {
      and.push({ returnedAt: null, dueDate: { lt: today } });
    }
    if (query.overdue === false) {
      and.push({
        OR: [{ returnedAt: { not: null } }, { dueDate: { gte: today } }],
      });
    }
    if (and.length > 0) where.AND = and;

    const [loans, policies] = await Promise.all([
      this.prisma.bookLoan.findMany({
        where,
        include: loanInclude,
        orderBy: { issuedAt: 'desc' },
      }),
      this.policyFineMap(),
    ]);
    return loans.map((loan) => this.toLoanView(loan, policies, now));
  }

  // ─────────────────────────── reservations ───────────────────────────

  async createReservation(dto: CreateReservationDto, userRef: UserRef) {
    const userId = await this.resolveUserId(userRef);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockBook(tx, dto.bookId);
        const user = await this.lockUser(tx, userId);
        if (!user || !user.isActive) {
          throw new UnauthorizedException('User not found');
        }

        const available = await tx.bookCopy.count({
          where: { bookId: dto.bookId, status: 'Available' },
        });
        if (available > 0) {
          throw new ConflictException(
            'Copies are available; no reservation is needed',
          );
        }

        const activeLoan = await tx.bookLoan.count({
          where: {
            borrowerId: userId,
            returnedAt: null,
            copy: { bookId: dto.bookId },
          },
        });
        if (activeLoan > 0) {
          throw new ConflictException('You already have this book issued');
        }

        const openReservation = await tx.bookReservation.count({
          where: {
            bookId: dto.bookId,
            userId,
            status: { in: ['Waiting', 'Ready'] },
          },
        });
        if (openReservation > 0) {
          throw new ConflictException(
            'You already have an open reservation for this book',
          );
        }

        return tx.bookReservation.create({
          data: { bookId: dto.bookId, userId, status: 'Waiting' },
          include: {
            book: { select: { id: true, title: true, authors: true } },
          },
        });
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException(
          'You already have an open reservation for this book',
        );
      }
      throw err;
    }
  }

  async cancelReservation(
    reservationId: string,
    userRef: UserRef,
    now = new Date(),
  ) {
    const userId = await this.resolveUserId(userRef);
    let hold: ReadyHoldInfo | null = null;
    try {
      await this.prisma.$transaction(async (tx) => {
        const initial = await tx.bookReservation.findUnique({
          where: { id: reservationId },
          select: {
            id: true,
            userId: true,
            bookId: true,
            copyId: true,
            status: true,
          },
        });
        if (!initial) throw new NotFoundException('Reservation not found');
        if (initial.userId !== userId) {
          throw new ForbiddenException(
            'You can only cancel your own reservation',
          );
        }
        if (initial.status !== 'Waiting' && initial.status !== 'Ready') {
          throw new ConflictException(
            `Reservation is already ${initial.status.toLowerCase()}`,
          );
        }

        await this.lockBook(tx, initial.bookId);
        await this.lockUser(tx, userId);
        const reservation = await tx.bookReservation.findUnique({
          where: { id: reservationId },
          select: {
            id: true,
            userId: true,
            bookId: true,
            copyId: true,
            status: true,
          },
        });
        if (!reservation) throw new NotFoundException('Reservation not found');
        if (reservation.userId !== userId) {
          throw new ForbiddenException(
            'You can only cancel your own reservation',
          );
        }
        if (
          reservation.status !== 'Waiting' &&
          reservation.status !== 'Ready'
        ) {
          throw new ConflictException(
            `Reservation is already ${reservation.status.toLowerCase()}`,
          );
        }

        const cancelled = await tx.bookReservation.updateMany({
          where: {
            id: reservationId,
            userId,
            status: reservation.status,
          },
          data: { status: 'Cancelled' },
        });
        if (cancelled.count !== 1) {
          throw new ConflictException('Reservation changed concurrently');
        }

        if (reservation.status === 'Ready' && reservation.copyId) {
          const copy = await tx.bookCopy.findUnique({
            where: { id: reservation.copyId },
            select: { id: true, status: true },
          });
          if (copy?.status === 'OnHold') {
            hold = await this.assignFreeCopy(tx, {
              copyId: copy.id,
              bookId: reservation.bookId,
              fromStatus: 'OnHold',
              now,
            });
          }
        }
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Reservation changed concurrently');
      }
      throw err;
    }

    await this.notifyReadyHolds(hold ? [hold] : []);
    return { id: reservationId, status: 'Cancelled' };
  }

  async listMyReservations(userRef: UserRef) {
    const userId = await this.resolveUserId(userRef);
    return this.prisma.bookReservation.findMany({
      where: { userId },
      include: {
        book: { select: { id: true, title: true, authors: true, isbn: true } },
        copy: { select: { id: true, accessionNumber: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ───────────────────────────── fines ─────────────────────────────

  private async finesWithDue(where: Prisma.LibraryFineWhereInput) {
    const scopeWhere: Prisma.LibraryFineWhereInput = {
      status: 'Pending',
      ...(where.userId ? { userId: where.userId } : {}),
      ...(where.loanId ? { loanId: where.loanId } : {}),
    };
    const [fines, due] = await Promise.all([
      this.prisma.libraryFine.findMany({
        where,
        include: fineInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.libraryFine.aggregate({
        where: scopeWhere,
        _sum: { amount: true },
      }),
    ]);
    return {
      items: fines,
      totalDue: due._sum.amount ?? 0,
    };
  }

  async listFines(query: FineQueryDto) {
    const where: Prisma.LibraryFineWhereInput = {};
    if (query.userId) where.userId = query.userId;
    if (query.status) where.status = query.status;
    if (query.reason) where.reason = query.reason;
    if (query.loanId) where.loanId = query.loanId;
    return this.finesWithDue(where);
  }

  async listMyFines(userRef: UserRef, query: FineQueryDto) {
    const userId = await this.resolveUserId(userRef);
    const where: Prisma.LibraryFineWhereInput = { userId };
    if (query.status) where.status = query.status;
    if (query.reason) where.reason = query.reason;
    if (query.loanId) where.loanId = query.loanId;
    return this.finesWithDue(where);
  }

  private assertCanSettleFine(actor: ActingUser, fine: { userId: string }) {
    if (actor.userId === fine.userId && actor.role !== 'Admin') {
      throw new ForbiddenException(
        'Librarians cannot settle their own fines; an Admin must do it',
      );
    }
  }

  async payFine(fineId: string, note: string | undefined, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    const now = new Date();
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const fine = await tx.libraryFine.findUnique({
          where: { id: fineId },
          select: { id: true, userId: true, status: true },
        });
        if (!fine) throw new NotFoundException('Fine not found');
        this.assertCanSettleFine(actor, fine);
        if (fine.status !== 'Pending') {
          throw new ConflictException(
            `Fine is already ${fine.status.toLowerCase()}`,
          );
        }

        const result = await tx.libraryFine.updateMany({
          where: { id: fineId, status: 'Pending' },
          data: {
            status: 'Paid',
            settledById: actor.userId,
            settledAt: now,
            ...(note?.trim() ? { note: note.trim() } : {}),
          },
        });
        if (result.count !== 1) {
          throw new ConflictException('Fine has already been settled');
        }
        const settled = await tx.libraryFine.findUnique({
          where: { id: fineId },
          include: fineInclude,
        });
        if (!settled) throw new NotFoundException('Fine not found');
        return settled;
      });
      return updated;
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Fine has already been settled');
      }
      throw err;
    }
  }

  async waiveFine(fineId: string, note: string, userRef: UserRef) {
    const trimmedNote = note?.trim();
    if (!trimmedNote) {
      throw new BadRequestException('A note is required to waive a fine');
    }
    const actor = await this.resolveActingUser(userRef);
    const now = new Date();
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const fine = await tx.libraryFine.findUnique({
          where: { id: fineId },
          select: { id: true, userId: true, status: true },
        });
        if (!fine) throw new NotFoundException('Fine not found');
        this.assertCanSettleFine(actor, fine);
        if (fine.status !== 'Pending') {
          throw new ConflictException(
            `Fine is already ${fine.status.toLowerCase()}`,
          );
        }

        const result = await tx.libraryFine.updateMany({
          where: { id: fineId, status: 'Pending' },
          data: {
            status: 'Waived',
            settledById: actor.userId,
            settledAt: now,
            note: trimmedNote,
          },
        });
        if (result.count !== 1) {
          throw new ConflictException('Fine has already been settled');
        }
        const settled = await tx.libraryFine.findUnique({
          where: { id: fineId },
          include: fineInclude,
        });
        if (!settled) throw new NotFoundException('Fine not found');
        return settled;
      });
      return updated;
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Fine has already been settled');
      }
      throw err;
    }
  }

  // ─────────────────────────── scheduled jobs ───────────────────────────

  /**
   * 00:10 IST: expire `Ready` holds past `expiresAt` and pass each copy on to
   * the next waiting borrower (or make it Available).
   */
  async expireReadyHolds(now = new Date()) {
    const candidates = await this.prisma.bookReservation.findMany({
      where: { status: 'Ready', expiresAt: { lte: now } },
      select: { id: true },
    });

    let expired = 0;
    const holdsToNotify: ReadyHoldInfo[] = [];

    for (const candidate of candidates) {
      const result = await this.prisma.$transaction(async (tx) => {
        const initial = await tx.bookReservation.findUnique({
          where: { id: candidate.id },
          select: {
            id: true,
            bookId: true,
            copyId: true,
            status: true,
            expiresAt: true,
          },
        });
        if (
          !initial ||
          initial.status !== 'Ready' ||
          !initial.expiresAt ||
          initial.expiresAt > now
        ) {
          return null;
        }

        await this.lockBook(tx, initial.bookId);
        const reservation = await tx.bookReservation.findUnique({
          where: { id: candidate.id },
          select: {
            id: true,
            bookId: true,
            copyId: true,
            status: true,
            expiresAt: true,
          },
        });
        if (
          !reservation ||
          reservation.status !== 'Ready' ||
          !reservation.expiresAt ||
          reservation.expiresAt > now
        ) {
          return null;
        }

        const expiredUpdate = await tx.bookReservation.updateMany({
          where: { id: candidate.id, status: 'Ready' },
          data: { status: 'Expired' },
        });
        if (expiredUpdate.count !== 1) return null;

        let hold: ReadyHoldInfo | null = null;
        if (reservation.copyId) {
          const copy = await tx.bookCopy.findUnique({
            where: { id: reservation.copyId },
            select: { id: true, status: true },
          });
          if (copy?.status === 'OnHold') {
            hold = await this.assignFreeCopy(tx, {
              copyId: copy.id,
              bookId: reservation.bookId,
              fromStatus: 'OnHold',
              now,
            });
          }
        }
        return { expired: true, hold };
      });

      if (result?.expired) {
        expired += 1;
        if (result.hold) holdsToNotify.push(result.hold);
      }
    }

    await this.notifyReadyHolds(holdsToNotify);
    return { expired, holdsAssigned: holdsToNotify.length };
  }

  /**
   * 08:00 IST: claim and send due-soon (2 days before and on due date) and
   * one-day-overdue reminders. Claiming `lastReminderOn = today` before send
   * makes reruns and multiple instances idempotent.
   */
  async sendDueReminders(now = new Date()) {
    const today = libraryToday(now);
    const twoDaysAhead = addLibraryDays(today, 2);
    const yesterday = addLibraryDays(today, -1);

    const loans = await this.prisma.bookLoan.findMany({
      where: {
        returnedAt: null,
        dueDate: { in: [twoDaysAhead, today, yesterday] },
      },
      select: {
        id: true,
        borrowerId: true,
        dueDate: true,
        copy: {
          select: { book: { select: { title: true } } },
        },
      },
    });

    let dueSoon = 0;
    let overdue = 0;

    for (const loan of loans) {
      const diff = diffLibraryDays(loan.dueDate, today);
      let type: NotificationType;
      let title: string;
      let body: string;
      if (diff === 2 || diff === 0) {
        type = NotificationType.BookDueSoon;
        title =
          diff === 0
            ? `Book due today: ${loan.copy.book.title}`
            : `Book due soon: ${loan.copy.book.title}`;
        body =
          diff === 0
            ? 'Please return it today.'
            : `Please return it by ${formatLibraryDate(loan.dueDate)}.`;
      } else if (diff === -1) {
        type = NotificationType.BookOverdue;
        title = `Book overdue: ${loan.copy.book.title}`;
        body = `This book was due on ${formatLibraryDate(loan.dueDate)}. Please return it.`;
      } else {
        continue;
      }

      const claimed = await this.prisma.$transaction(async (tx) =>
        tx.bookLoan.updateMany({
          where: {
            id: loan.id,
            returnedAt: null,
            OR: [{ lastReminderOn: null }, { lastReminderOn: { not: today } }],
          },
          data: { lastReminderOn: today },
        }),
      );
      if (claimed.count !== 1) continue;

      if (diff === 2 || diff === 0) dueSoon += 1;
      else overdue += 1;

      await this.notify([loan.borrowerId], type, title, body, {
        loanId: loan.id,
      });
    }

    return { sent: dueSoon + overdue, dueSoon, overdue };
  }
}
