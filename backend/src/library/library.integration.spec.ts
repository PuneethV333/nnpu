import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ValidationPipe,
  type ExecutionContext,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import type { Server } from 'node:http';
import { Pool } from 'pg';
import request from 'supertest';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import { PrismaClient, type Role } from '@/generated/prisma';
import type { LoggerService } from '@/logger/logger.service';
import type { NotificationService } from '@/notification/notification.service';
import { PrismaService } from '@/prisma/prisma.service';
import type { ProfileRedisService } from '@/redis/redis.service';
import {
  formatLibraryDate,
  holdExpiresAt,
  libraryToday,
  parseLibraryDate,
} from './library-date.util';
import { LibraryController } from './library.controller';
import { LibraryGuard } from './library.guard';
import { LibraryService } from './library.service';

/**
 * Real-PostgreSQL integration coverage for the library module.
 *
 * Deliberately opt-in: normal unit runs skip this file. Point
 * `LIBRARY_TEST_DATABASE_URL` at a migrated local scratch database, e.g.
 *
 *   LIBRARY_TEST_DATABASE_URL=postgresql://nnpu:nnpu@127.0.0.1:55432/nnpu_library_verify?schema=public \
 *     npx jest src/library/library.integration.spec.ts --runInBand
 *
 * The test truncates library/user tables, so it refuses any non-local host.
 */
const TEST_DATABASE_URL = process.env['LIBRARY_TEST_DATABASE_URL'];
const describeWithDatabase = TEST_DATABASE_URL ? describe : describe.skip;

describeWithDatabase('LibraryService against PostgreSQL', () => {
  let pool: Pool;
  let prisma: PrismaClient;
  let service: LibraryService;
  let notifications: { notifyUsers: jest.Mock };
  let logger: { warn: jest.Mock; log: jest.Mock; error: jest.Mock };
  let profileRedis: { del: jest.Mock };
  let userSequence = 0;

  beforeAll(async () => {
    if (!TEST_DATABASE_URL) {
      throw new Error('LIBRARY_TEST_DATABASE_URL is required');
    }
    const parsed = new URL(TEST_DATABASE_URL);
    if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
      throw new Error(
        `LIBRARY_TEST_DATABASE_URL must point to a local test database, got ${parsed.hostname}`,
      );
    }

    pool = new Pool({ connectionString: TEST_DATABASE_URL });
    prisma = new PrismaClient({
      adapter: new PrismaPg(pool, { disposeExternalPool: true }),
    });
    await prisma.$connect();

    notifications = { notifyUsers: jest.fn() };
    logger = {
      warn: jest.fn(),
      log: jest.fn(),
      error: jest.fn(),
    };
    profileRedis = { del: jest.fn() };

    service = new LibraryService(
      prisma as unknown as PrismaService,
      logger as unknown as LoggerService,
      notifications as unknown as NotificationService,
      profileRedis as unknown as ProfileRedisService,
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    userSequence = 0;
    notifications.notifyUsers.mockReset();
    notifications.notifyUsers.mockResolvedValue(undefined);
    logger.warn.mockReset();
    logger.log.mockReset();
    logger.error.mockReset();
    profileRedis.del.mockReset();

    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "LibraryFine", "BookReservation", "BookLoan", "BookCopy", "Book", "BookCategory", "LibraryPolicy", "Notification", "DeviceToken", "Auth", "PersonalDetails", "User", "Section", "Class", "AcademicYear" CASCADE',
    );
  });

  const seedSection = async (options: {
    name: string;
    className: string;
    label: string;
  }) => {
    const academicYear = await prisma.academicYear.create({
      data: {
        label: options.label,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2027-04-30'),
      },
    });
    const classRow = await prisma.class.create({
      data: { name: options.className },
    });
    return prisma.section.create({
      data: {
        name: options.name,
        session: options.name,
        classId: classRow.id,
        academicYearId: academicYear.id,
      },
    });
  };

  const seedUser = async (
    options: {
      role?: Role;
      name?: string;
      isLibrarian?: boolean;
      isActive?: boolean;
      sectionId?: string;
    } = {},
  ): Promise<{ id: string; authId: string; name: string }> => {
    const sequence = ++userSequence;
    const id = `library-it-user-${sequence}`;
    const authId = `library-it-auth-${sequence}`;
    const name = options.name ?? `Test User ${sequence}`;

    await prisma.user.create({
      data: {
        id,
        role: options.role ?? 'Student',
        isActive: options.isActive ?? true,
        isLibrarian: options.isLibrarian ?? false,
        ...(options.sectionId
          ? { section: { connect: { id: options.sectionId } } }
          : {}),
        details: {
          create: {
            name,
            email: `${id}@example.test`,
          },
        },
        auth: {
          create: {
            authId,
            password: 'not-used-in-library-tests',
          },
        },
      },
    });

    return { id, authId, name };
  };

  const createBookWithCopy = async (
    accessionNumber: string,
    price?: number,
  ) => {
    const book = await service.createBook({
      title: `Title for ${accessionNumber}`,
      authors: ['Test Author'],
      language: 'English',
    });
    const copy = await service.createCopy(book.id, {
      accessionNumber,
      ...(price === undefined ? {} : { price }),
    });
    return { book, copy };
  };

  const createStudentPolicy = async (overrides: {
    maxBooks?: number;
    loanDays?: number;
    maxRenewals?: number;
    finePerDay?: number;
    holdDays?: number;
  }) => {
    return service.createPolicy({
      role: 'Student',
      maxBooks: overrides.maxBooks ?? 3,
      loanDays: overrides.loanDays ?? 14,
      maxRenewals: overrides.maxRenewals ?? 1,
      finePerDay: overrides.finePerDay ?? 0,
      holdDays: overrides.holdDays ?? 2,
    });
  };

  it('allows only one of two simultaneous issues of the same copy', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrowerA = await seedUser();
    const borrowerB = await seedUser();
    await createStudentPolicy({ maxBooks: 2, loanDays: 7 });
    const { copy } = await createBookWithCopy('IT-ACC-001');

    const now = new Date('2026-02-01T04:30:00.000Z'); // 10:00 IST
    const results = await Promise.allSettled([
      service.issueLoan(
        { accessionNumber: copy.accessionNumber, borrowerId: borrowerA.id },
        admin.authId,
        now,
      ),
      service.issueLoan(
        { accessionNumber: copy.accessionNumber, borrowerId: borrowerB.id },
        admin.authId,
        now,
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);

    const loans = await prisma.bookLoan.findMany({
      where: { copyId: copy.id },
    });
    expect(loans).toHaveLength(1);
    expect(loans[0].returnedAt).toBeNull();

    const storedCopy = await prisma.bookCopy.findUniqueOrThrow({
      where: { id: copy.id },
    });
    expect(storedCopy.status).toBe('Issued');
  });

  it('enforces maxBooks when two issues for the same borrower run together', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    await createStudentPolicy({ maxBooks: 1, loanDays: 7 });
    const first = await createBookWithCopy('IT-ACC-002');
    const second = await createBookWithCopy('IT-ACC-003');

    const now = new Date('2026-02-02T04:30:00.000Z');
    const results = await Promise.allSettled([
      service.issueLoan(
        {
          accessionNumber: first.copy.accessionNumber,
          borrowerId: borrower.id,
        },
        admin.authId,
        now,
      ),
      service.issueLoan(
        {
          accessionNumber: second.copy.accessionNumber,
          borrowerId: borrower.id,
        },
        admin.authId,
        now,
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);

    const activeLoans = await prisma.bookLoan.count({
      where: { borrowerId: borrower.id, returnedAt: null },
    });
    expect(activeLoans).toBe(1);
  });

  it('rejects unavailable copies, the active-loan limit and borrowers with pending fines', async () => {
    const librarian = await seedUser({
      role: 'Teacher',
      isLibrarian: true,
    });
    const borrower = await seedUser();
    const otherBorrower = await seedUser();
    await createStudentPolicy({
      maxBooks: 1,
      loanDays: 1,
      finePerDay: 5,
    });
    const first = await createBookWithCopy('IT-ACC-LIMIT-1');
    const second = await createBookWithCopy('IT-ACC-LIMIT-2');

    const issuedAt = new Date('2026-02-10T04:30:00.000Z'); // 2026-02-10 10:00 IST
    await service.issueLoan(
      {
        accessionNumber: first.copy.accessionNumber,
        borrowerId: borrower.id,
      },
      librarian.authId,
      issuedAt,
    );

    await expect(
      service.issueLoan(
        {
          accessionNumber: first.copy.accessionNumber,
          borrowerId: otherBorrower.id,
        },
        librarian.authId,
        issuedAt,
      ),
    ).rejects.toThrow(/Copy is not available \(Issued\)/);

    await expect(
      service.issueLoan(
        {
          accessionNumber: second.copy.accessionNumber,
          borrowerId: borrower.id,
        },
        librarian.authId,
        issuedAt,
      ),
    ).rejects.toThrow(/limit of 1 active loans/);

    // Return two days late (due 2026-02-11, returned 2026-02-13) => Rs 10 pending fine.
    await service.returnLoan(
      (
        await prisma.bookLoan.findFirstOrThrow({
          where: { borrowerId: borrower.id },
        })
      ).id,
      {},
      librarian.authId,
      new Date('2026-02-13T04:30:00.000Z'),
    );
    const fine = await prisma.libraryFine.findFirstOrThrow({
      where: { userId: borrower.id, status: 'Pending' },
    });
    expect(fine.amount).toBe(10);

    await expect(
      service.issueLoan(
        {
          accessionNumber: second.copy.accessionNumber,
          borrowerId: borrower.id,
        },
        librarian.authId,
        new Date('2026-02-13T04:30:00.000Z'),
      ),
    ).rejects.toThrow(/unpaid library fines/);
  });

  it('assigns a single freed copy to only one of two competing returns', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrowerA = await seedUser();
    const borrowerB = await seedUser();
    const reserver = await seedUser();
    await createStudentPolicy({ maxBooks: 2, loanDays: 14, holdDays: 3 });

    const book = await service.createBook({
      title: 'Contended Title',
      authors: ['Author'],
    });
    const copyA = await service.createCopy(book.id, {
      accessionNumber: 'IT-ACC-004',
    });
    const copyB = await service.createCopy(book.id, {
      accessionNumber: 'IT-ACC-005',
    });

    const now = new Date('2026-02-03T04:30:00.000Z'); // 10:00 IST
    const loanA = await service.issueLoan(
      { accessionNumber: copyA.accessionNumber, borrowerId: borrowerA.id },
      admin.authId,
      now,
    );
    const loanB = await service.issueLoan(
      { accessionNumber: copyB.accessionNumber, borrowerId: borrowerB.id },
      admin.authId,
      now,
    );
    const reservation = await service.createReservation(
      { bookId: book.id },
      reserver.authId,
    );
    expect(reservation.status).toBe('Waiting');

    const results = await Promise.allSettled([
      service.returnLoan(loanA.id, {}, admin.authId, now),
      service.returnLoan(loanB.id, {}, admin.authId, now),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2);

    const storedReservation = await prisma.bookReservation.findUniqueOrThrow({
      where: { id: reservation.id },
    });
    expect(storedReservation.status).toBe('Ready');
    expect(storedReservation.copyId).toBeTruthy();
    expect(storedReservation.expiresAt?.toISOString()).toBe(
      holdExpiresAt(libraryToday(now), 3).toISOString(),
    );

    const copies = await prisma.bookCopy.findMany({
      where: { bookId: book.id },
    });
    expect(copies.map((copy) => copy.status).sort()).toEqual([
      'Available',
      'OnHold',
    ]);

    const calls = notifications.notifyUsers.mock.calls as unknown[][];
    const readyCalls = calls.filter(
      (call) => call[1] === 'BookReservationReady',
    );
    expect(readyCalls).toHaveLength(1);
    expect(readyCalls[0][4]).toEqual({
      reservationId: reservation.id,
      bookId: book.id,
    });
  });

  it('lets only one of two simultaneous payments settle a fine', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    await createStudentPolicy({
      maxBooks: 2,
      loanDays: 1,
      finePerDay: 7,
    });
    const { copy } = await createBookWithCopy('IT-ACC-006');

    const issuedAt = new Date('2026-01-01T04:30:00.000Z'); // 2026-01-01 10:00 IST
    const loan = await service.issueLoan(
      { accessionNumber: copy.accessionNumber, borrowerId: borrower.id },
      admin.authId,
      issuedAt,
    );
    // Due 2026-01-02; returning on Jan 4 is 2 days late => ₹14.
    await service.returnLoan(
      loan.id,
      {},
      admin.authId,
      new Date('2026-01-04T04:30:00.000Z'),
    );

    const fine = await prisma.libraryFine.findFirstOrThrow({
      where: { loanId: loan.id, reason: 'Overdue' },
    });
    expect(fine.amount).toBe(14);
    expect(fine.status).toBe('Pending');

    const results = await Promise.allSettled([
      service.payFine(fine.id, 'cash', admin.authId),
      service.payFine(fine.id, undefined, admin.authId),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);

    const settled = await prisma.libraryFine.findUniqueOrThrow({
      where: { id: fine.id },
    });
    expect(settled.status).toBe('Paid');
    expect(settled.settledById).toBe(admin.id);
    expect(settled.settledAt).not.toBeNull();

    const allFines = await prisma.libraryFine.findMany({
      where: { loanId: loan.id },
    });
    expect(allFines).toHaveLength(1);

    const mine = await service.listMyFines(borrower.authId, {});
    expect(mine.totalDue).toBe(0);
    expect(mine.items).toHaveLength(1);
  });

  it("keeps one user's repeated /me calls scoped to that user's own records", async () => {
    const admin = await seedUser({ role: 'Admin' });
    const userOne = await seedUser();
    const userTwo = await seedUser();
    const otherBorrower = await seedUser();
    await createStudentPolicy({
      maxBooks: 2,
      loanDays: 1,
      finePerDay: 5,
    });

    const bookOne = await service.createBook({
      title: 'Ownership One',
      authors: ['Author'],
    });
    const copyOne = await service.createCopy(bookOne.id, {
      accessionNumber: 'IT-ACC-007',
    });
    const bookTwo = await service.createBook({
      title: 'Ownership Two',
      authors: ['Author'],
    });
    const copyTwo = await service.createCopy(bookTwo.id, {
      accessionNumber: 'IT-ACC-008',
    });

    // userTwo gets an overdue fine and also a waiting reservation.
    const loan = await service.issueLoan(
      { accessionNumber: copyOne.accessionNumber, borrowerId: userTwo.id },
      admin.authId,
      new Date('2026-01-01T04:30:00.000Z'),
    );
    await service.issueLoan(
      {
        accessionNumber: copyTwo.accessionNumber,
        borrowerId: otherBorrower.id,
      },
      admin.authId,
      new Date('2026-01-01T04:30:00.000Z'),
    );
    const reservation = await service.createReservation(
      { bookId: bookTwo.id },
      userTwo.authId,
    );
    await service.returnLoan(
      loan.id,
      {},
      admin.authId,
      new Date('2026-01-04T04:30:00.000Z'),
    );

    expect(
      await prisma.libraryFine.count({ where: { userId: userTwo.id } }),
    ).toBe(1);

    expect(await service.listMyLoans(userOne.authId, {})).toEqual([]);
    expect(await service.listMyReservations(userOne.authId)).toEqual([]);

    // Even if a query string tries to name userTwo, /me derives the owner
    // from the JWT identity and ignores it.
    const spoofedFines = await service.listMyFines(userOne.authId, {
      userId: userTwo.id,
    });
    expect(spoofedFines.items).toEqual([]);
    expect(spoofedFines.totalDue).toBe(0);

    await expect(
      service.cancelReservation(reservation.id, userOne.authId),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const stillThere = await prisma.bookReservation.findUniqueOrThrow({
      where: { id: reservation.id },
    });
    expect(stillThere.status).toBe('Waiting');
  });

  it('uses the IST calendar date for due dates and overdue boundaries at 00:00–05:30 IST', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    await createStudentPolicy({
      maxBooks: 3,
      loanDays: 7,
      finePerDay: 10,
    });

    const book = await service.createBook({
      title: 'Midnight Book',
      authors: ['Author'],
    });
    const copyA = await service.createCopy(book.id, {
      accessionNumber: 'IT-ACC-009',
    });
    const copyB = await service.createCopy(book.id, {
      accessionNumber: 'IT-ACC-010',
    });
    const copyC = await service.createCopy(book.id, {
      accessionNumber: 'IT-ACC-011',
    });

    // 2026-01-09T18:30Z = 2026-01-10 00:00 IST
    const istMidnight = new Date('2026-01-09T18:30:00.000Z');
    // 2026-01-09T23:59:59Z = 2026-01-10 05:29:59 IST
    const before0530 = new Date('2026-01-09T23:59:59.000Z');

    const loanA = await service.issueLoan(
      { accessionNumber: copyA.accessionNumber, borrowerId: borrower.id },
      admin.authId,
      istMidnight,
    );
    const loanB = await service.issueLoan(
      { accessionNumber: copyB.accessionNumber, borrowerId: borrower.id },
      admin.authId,
      before0530,
    );

    expect(formatLibraryDate(loanA.dueDate)).toBe('2026-01-17');
    expect(loanA.dueDate.toISOString()).toBe('2026-01-17T00:00:00.000Z');
    expect(formatLibraryDate(loanB.dueDate)).toBe('2026-01-17');
    expect(loanB.dueDate.toISOString()).toBe('2026-01-17T00:00:00.000Z');

    const dueDate = parseLibraryDate('2026-01-10');
    const thirdLoan = await prisma.bookLoan.create({
      data: {
        copyId: copyC.id,
        borrowerId: borrower.id,
        issuedById: admin.id,
        issuedAt: new Date('2026-01-03T04:30:00.000Z'),
        dueDate,
      },
    });
    await prisma.bookCopy.update({
      where: { id: copyC.id },
      data: { status: 'Issued' },
    });

    // 2026-01-10T18:29:59Z = 2026-01-10 23:59:59 IST: still due today.
    const beforeDueEnds = await service.listMyLoans(
      borrower.authId,
      {},
      new Date('2026-01-10T18:29:59.000Z'),
    );
    const beforeView = beforeDueEnds.find((loan) => loan.id === thirdLoan.id);
    expect(beforeView).toMatchObject({
      isOverdue: false,
      daysOverdue: 0,
      accruedFine: 0,
    });

    // 2026-01-10T18:30:00Z = 2026-01-11 00:00 IST, even though UTC is still
    // Jan 10. This is the 00:00–05:30 IST window the school date helper guards.
    const afterIstMidnight = await service.listMyLoans(
      borrower.authId,
      {},
      new Date('2026-01-10T18:30:00.000Z'),
    );
    const afterView = afterIstMidnight.find((loan) => loan.id === thirdLoan.id);
    expect(afterView).toMatchObject({
      isOverdue: true,
      daysOverdue: 1,
      accruedFine: 10,
    });

    // Return at 00:15 IST on Jan 11: stored fine is one day, not zero.
    await service.returnLoan(
      thirdLoan.id,
      {},
      admin.authId,
      new Date('2026-01-10T18:45:00.000Z'),
    );
    const fine = await prisma.libraryFine.findFirstOrThrow({
      where: { loanId: thirdLoan.id, reason: 'Overdue' },
    });
    expect(fine.amount).toBe(10);
  });

  it('claims due/overdue reminders so reruns do not duplicate pushes', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    await createStudentPolicy({ maxBooks: 5, loanDays: 14 });
    const book = await service.createBook({
      title: 'Reminder Book',
      authors: ['Author'],
    });

    const now = new Date('2026-03-10T02:30:00.000Z'); // 08:00 IST
    const today = parseLibraryDate('2026-03-10');
    const dueDates = [
      new Date('2026-03-12T00:00:00.000Z'), // two days ahead
      today, // due today
      new Date('2026-03-09T00:00:00.000Z'), // one day overdue
    ];

    const loanIds: string[] = [];
    for (const [index, dueDate] of dueDates.entries()) {
      const copy = await service.createCopy(book.id, {
        accessionNumber: `IT-REM-${index + 1}`,
      });
      await prisma.bookCopy.update({
        where: { id: copy.id },
        data: { status: 'Issued' },
      });
      const loan = await prisma.bookLoan.create({
        data: {
          copyId: copy.id,
          borrowerId: borrower.id,
          issuedById: admin.id,
          issuedAt: new Date('2026-03-01T04:30:00.000Z'),
          dueDate,
        },
      });
      loanIds.push(loan.id);
    }

    const first = await service.sendDueReminders(now);
    expect(first).toEqual({ sent: 3, dueSoon: 2, overdue: 1 });

    const calls = notifications.notifyUsers.mock.calls as unknown[][];
    expect(calls.filter((call) => call[1] === 'BookDueSoon')).toHaveLength(2);
    expect(calls.filter((call) => call[1] === 'BookOverdue')).toHaveLength(1);
    for (const call of calls) {
      expect(call[4]).toMatchObject({
        loanId: expect.any(String) as string,
      });
    }

    const claims = await prisma.bookLoan.findMany({
      where: { id: { in: loanIds } },
      select: { lastReminderOn: true },
    });
    for (const claim of claims) {
      expect(claim.lastReminderOn?.toISOString()).toBe(
        '2026-03-10T00:00:00.000Z',
      );
    }

    const rerun = await service.sendDueReminders(now);
    expect(rerun).toEqual({ sent: 0, dueSoon: 0, overdue: 0 });
  });

  it('expires a ready hold and passes the copy to the next waiting borrower', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const firstBorrower = await seedUser();
    const secondBorrower = await seedUser();
    const thirdBorrower = await seedUser();
    await createStudentPolicy({ maxBooks: 2, loanDays: 14, holdDays: 2 });
    const { book, copy } = await createBookWithCopy('IT-ACC-012');

    const now = new Date('2026-04-01T04:30:00.000Z'); // 2026-04-01 10:00 IST
    const loan = await service.issueLoan(
      { accessionNumber: copy.accessionNumber, borrowerId: firstBorrower.id },
      admin.authId,
      now,
    );

    const firstReservation = await service.createReservation(
      { bookId: book.id },
      secondBorrower.authId,
    );
    const secondReservation = await service.createReservation(
      { bookId: book.id },
      thirdBorrower.authId,
    );
    // Make the oldest-waiter ordering explicit rather than relying on ids.
    await prisma.bookReservation.update({
      where: { id: firstReservation.id },
      data: { createdAt: new Date('2026-04-01T00:00:00.000Z') },
    });
    await prisma.bookReservation.update({
      where: { id: secondReservation.id },
      data: { createdAt: new Date('2026-04-01T00:00:01.000Z') },
    });

    await service.returnLoan(loan.id, {}, admin.authId, now);
    let stored = await prisma.bookReservation.findUniqueOrThrow({
      where: { id: firstReservation.id },
    });
    expect(stored.status).toBe('Ready');
    expect(stored.copyId).toBe(copy.id);
    expect(stored.expiresAt?.toISOString()).toBe(
      holdExpiresAt(libraryToday(now), 2).toISOString(),
    );

    const expiresAt = stored.expiresAt;
    if (!expiresAt) throw new Error('hold expiry was not set');

    const tooEarly = await service.expireReadyHolds(
      new Date(expiresAt.getTime() - 1),
    );
    expect(tooEarly).toEqual({ expired: 0, holdsAssigned: 0 });

    const expired = await service.expireReadyHolds(expiresAt);
    expect(expired).toEqual({ expired: 1, holdsAssigned: 1 });

    stored = await prisma.bookReservation.findUniqueOrThrow({
      where: { id: firstReservation.id },
    });
    expect(stored.status).toBe('Expired');

    const nextHold = await prisma.bookReservation.findUniqueOrThrow({
      where: { id: secondReservation.id },
    });
    expect(nextHold.status).toBe('Ready');
    expect(nextHold.copyId).toBe(copy.id);
    expect(nextHold.expiresAt?.toISOString()).toBe(
      holdExpiresAt(libraryToday(expiresAt), 2).toISOString(),
    );

    const storedCopy = await prisma.bookCopy.findUniqueOrThrow({
      where: { id: copy.id },
    });
    expect(storedCopy.status).toBe('OnHold');
  });

  it('searches books by title/author/ISBN with pagination and available copy counts', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    await createStudentPolicy({ maxBooks: 2, loanDays: 7 });

    const category = await service.createCategory({ name: 'Physics' });
    const hawking = await service.createBook({
      title: 'A Brief History of Time',
      authors: ['Stephen Hawking', 'Co Author'],
      isbn: '9780553380163',
      categoryId: category.id,
    });
    await service.createBook({
      title: 'Other Shelf',
      authors: ['Someone Else'],
      isbn: '9780000000002',
    });
    const copyOne = await service.createCopy(hawking.id, {
      accessionNumber: 'IT-SEARCH-1',
    });
    await service.createCopy(hawking.id, {
      accessionNumber: 'IT-SEARCH-2',
    });
    await service.issueLoan(
      { accessionNumber: copyOne.accessionNumber, borrowerId: borrower.id },
      admin.authId,
      new Date('2026-07-01T04:30:00.000Z'),
    );

    const byAuthor = await service.searchBooks({
      search: 'hawking',
      page: 1,
      pageSize: 10,
    });
    expect(byAuthor.total).toBe(1);
    expect(byAuthor.totalPages).toBe(1);
    expect(byAuthor.items[0]?.id).toBe(hawking.id);
    expect(byAuthor.items[0]?.availableCopies).toBe(1);

    const byIsbn = await service.searchBooks({ isbn: '9780553' });
    expect(byIsbn.items.map((book) => book.id)).toEqual([hawking.id]);

    const byTitle = await service.searchBooks({
      title: 'history',
      page: 1,
      pageSize: 1,
    });
    expect(byTitle.total).toBe(1);
    expect(byTitle.items).toHaveLength(1);

    const categoryBooks = await service.searchBooks({
      categoryId: category.id,
      page: 1,
      pageSize: 10,
    });
    expect(categoryBooks.total).toBe(1);

    const none = await service.searchBooks({ search: 'no-such-title' });
    expect(none).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
      totalPages: 0,
    });
  });

  it('renews only within policy and blocks renewal when someone is waiting', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    const waiter = await seedUser();
    await createStudentPolicy({
      maxBooks: 2,
      loanDays: 7,
      maxRenewals: 1,
    });
    const { book, copy } = await createBookWithCopy('IT-ACC-015');

    const issuedAt = new Date('2026-08-01T04:30:00.000Z'); // 2026-08-01 IST
    const loan = await service.issueLoan(
      { accessionNumber: copy.accessionNumber, borrowerId: borrower.id },
      admin.authId,
      issuedAt,
    );
    expect(formatLibraryDate(loan.dueDate)).toBe('2026-08-08');

    const renewed = await service.renewLoan(
      loan.id,
      new Date('2026-08-03T04:30:00.000Z'), // 2026-08-03 IST
    );
    expect(renewed.renewCount).toBe(1);
    expect(formatLibraryDate(renewed.dueDate)).toBe('2026-08-10');

    await expect(
      service.renewLoan(loan.id, new Date('2026-08-04T04:30:00.000Z')),
    ).rejects.toBeInstanceOf(ConflictException);

    // Even a fresh loan with renewals left cannot renew while a reservation waits.
    const borrowerTwo = await seedUser();
    await prisma.bookLoan.update({
      where: { id: loan.id },
      data: { returnedAt: new Date('2026-08-04T04:30:00.000Z') },
    });
    await prisma.bookCopy.update({
      where: { id: copy.id },
      data: { status: 'Issued' },
    });
    // Recreate an active loan directly with renewals left, and a waiting hold.
    await prisma.bookLoan.create({
      data: {
        copyId: copy.id,
        borrowerId: borrowerTwo.id,
        issuedById: admin.id,
        issuedAt: new Date('2026-08-05T04:30:00.000Z'),
        dueDate: parseLibraryDate('2026-08-12'),
        renewCount: 0,
      },
    });
    await service.createReservation({ bookId: book.id }, waiter.authId);

    const activeLoan = await prisma.bookLoan.findFirstOrThrow({
      where: { copyId: copy.id, returnedAt: null },
    });
    await expect(
      service.renewLoan(activeLoan.id, new Date('2026-08-06T04:30:00.000Z')),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('handles damage returns and lost copies with their fines', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    const borrowerTwo = await seedUser();
    await createStudentPolicy({ maxBooks: 2, loanDays: 7 });
    const { copy: damagedCopy } = await createBookWithCopy('IT-ACC-016');
    const { copy: lostCopy } = await createBookWithCopy('IT-ACC-017', 450);

    const now = new Date('2026-09-01T04:30:00.000Z');
    const damagedLoan = await service.issueLoan(
      {
        accessionNumber: damagedCopy.accessionNumber,
        borrowerId: borrower.id,
      },
      admin.authId,
      now,
    );
    await service.returnLoan(
      damagedLoan.id,
      { damageAmount: 120, damageNote: 'Water damage' },
      admin.authId,
      now,
    );
    const damaged = await prisma.bookCopy.findUniqueOrThrow({
      where: { id: damagedCopy.id },
    });
    expect(damaged.status).toBe('Damaged');
    const damageFine = await prisma.libraryFine.findFirstOrThrow({
      where: { loanId: damagedLoan.id, reason: 'Damage' },
    });
    expect(damageFine.amount).toBe(120);
    expect(damageFine.note).toBe('Water damage');

    const lostLoan = await service.issueLoan(
      {
        accessionNumber: lostCopy.accessionNumber,
        borrowerId: borrowerTwo.id,
      },
      admin.authId,
      now,
    );
    await service.markLoanLost(lostLoan.id, {}, admin.authId, now);
    const lost = await prisma.bookCopy.findUniqueOrThrow({
      where: { id: lostCopy.id },
    });
    expect(lost.status).toBe('Lost');
    const lostFine = await prisma.libraryFine.findFirstOrThrow({
      where: { loanId: lostLoan.id, reason: 'Lost' },
    });
    expect(lostFine.amount).toBe(450);

    // Waive with a note; a second waive must conflict.
    await expect(
      service.waiveFine(lostFine.id, '   ', admin.authId),
    ).rejects.toBeInstanceOf(BadRequestException);
    const waived = await service.waiveFine(
      lostFine.id,
      'Management approved',
      admin.authId,
    );
    expect(waived.status).toBe('Waived');
    expect(waived.settledById).toBe(admin.id);
    expect(waived.note).toBe('Management approved');
    await expect(
      service.waiveFine(lostFine.id, 'again', admin.authId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('prevents any actor from issuing to or settling a fine for themselves', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const librarian = await seedUser({
      role: 'Teacher',
      isLibrarian: true,
    });
    const otherLibrarian = await seedUser({
      role: 'Teacher',
      isLibrarian: true,
    });
    await service.createPolicy({
      role: 'Teacher',
      maxBooks: 2,
      loanDays: 7,
      finePerDay: 5,
      holdDays: 2,
    });
    const { copy } = await createBookWithCopy('IT-ACC-018');

    // Self-issue is forbidden regardless of role.
    await expect(
      service.issueLoan(
        { accessionNumber: copy.accessionNumber, borrowerId: librarian.id },
        librarian.authId,
        new Date('2026-10-01T04:30:00.000Z'),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.issueLoan(
        { accessionNumber: copy.accessionNumber, borrowerId: admin.id },
        admin.authId,
        new Date('2026-10-01T04:30:00.000Z'),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Another librarian may issue to this librarian, but the borrower still
    // cannot settle their own fine; a second librarian has to do it.
    const loan = await service.issueLoan(
      { accessionNumber: copy.accessionNumber, borrowerId: librarian.id },
      otherLibrarian.authId,
      new Date('2026-10-01T04:30:00.000Z'),
    );
    const fineDue = new Date('2026-10-10T04:30:00.000Z');
    await service.returnLoan(loan.id, {}, otherLibrarian.authId, fineDue);
    const fine = await prisma.libraryFine.findFirstOrThrow({
      where: { loanId: loan.id, reason: 'Overdue' },
    });

    await expect(
      service.payFine(fine.id, undefined, librarian.authId),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.waiveFine(fine.id, 'self waiver', librarian.authId),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const paid = await service.payFine(
      fine.id,
      undefined,
      otherLibrarian.authId,
    );
    expect(paid.status).toBe('Paid');
    expect(paid.settledById).toBe(otherLibrarian.id);
  });

  it('runs the full circulation flow: issue, renew, late return, fine, pay, zero due', async () => {
    const librarian = await seedUser({
      role: 'Teacher',
      isLibrarian: true,
    });
    const payer = await seedUser({
      role: 'Teacher',
      isLibrarian: true,
    });
    const student = await seedUser({ role: 'Student' });
    await createStudentPolicy({
      maxBooks: 2,
      loanDays: 7,
      maxRenewals: 1,
      finePerDay: 5,
      holdDays: 2,
    });
    const { book, copy } = await createBookWithCopy('IT-ACC-020');

    // 2026-01-01 10:00 IST -> due 2026-01-08.
    const issuedAt = new Date('2026-01-01T04:30:00.000Z');
    const loan = await service.issueLoan(
      { accessionNumber: copy.accessionNumber, borrowerId: student.id },
      librarian.authId,
      issuedAt,
    );
    expect(formatLibraryDate(loan.dueDate)).toBe('2026-01-08');
    expect(notifications.notifyUsers).toHaveBeenCalledWith(
      [student.id],
      'BookIssued',
      `Book issued: ${book.title}`,
      'Due on 2026-01-08.',
      { loanId: loan.id },
    );

    // Renew on 2026-01-03 -> due 2026-01-10.
    const renewed = await service.renewLoan(
      loan.id,
      new Date('2026-01-03T04:30:00.000Z'),
    );
    expect(renewed.renewCount).toBe(1);
    expect(formatLibraryDate(renewed.dueDate)).toBe('2026-01-10');

    // Return on 2026-01-12 -> 2 days overdue -> Rs 10 fine.
    const returned = await service.returnLoan(
      loan.id,
      {},
      librarian.authId,
      new Date('2026-01-12T04:30:00.000Z'),
    );
    expect(returned.returnedAt).not.toBeNull();

    const fine = await prisma.libraryFine.findFirstOrThrow({
      where: { loanId: loan.id, reason: 'Overdue' },
    });
    expect(fine.amount).toBe(10);
    expect(fine.status).toBe('Pending');
    expect(notifications.notifyUsers).toHaveBeenCalledWith(
      [student.id],
      'LibraryFineAdded',
      'Library fine added',
      'A library fine of ₹10 was added (overdue).',
      { loanId: loan.id },
    );

    const beforePay = await service.listMyFines(student.authId, {});
    expect(beforePay.totalDue).toBe(10);
    expect(beforePay.items).toHaveLength(1);
    expect(beforePay.items[0]?.status).toBe('Pending');

    // The borrower cannot pay their own fine in person; another librarian records it.
    const paid = await service.payFine(fine.id, 'cash', payer.authId);
    expect(paid.status).toBe('Paid');
    expect(paid.settledById).toBe(payer.id);

    const afterPay = await service.listMyFines(student.authId, {});
    expect(afterPay.totalDue).toBe(0);
    expect(afterPay.items).toHaveLength(1);
    expect(afterPay.items[0]?.status).toBe('Paid');
  });

  it('notifies BookIssued after commit with title, due date and loanId data', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    await createStudentPolicy({ maxBooks: 2, loanDays: 7 });
    const { book, copy } = await createBookWithCopy('IT-ACC-019');

    let loanVisibleInCallback: string | null = null;
    notifications.notifyUsers.mockImplementation(
      async (
        _userIds: string[],
        _type: string,
        _title: string,
        _body: string,
        data?: { loanId?: string },
      ) => {
        if (data?.loanId) {
          const row = await prisma.bookLoan.findUnique({
            where: { id: data.loanId },
            select: { id: true },
          });
          loanVisibleInCallback = row?.id ?? null;
        }
      },
    );

    const issuedAt = new Date('2026-02-01T04:30:00.000Z'); // 2026-02-01 10:00 IST
    const loan = await service.issueLoan(
      { accessionNumber: copy.accessionNumber, borrowerId: borrower.id },
      admin.authId,
      issuedAt,
    );

    expect(notifications.notifyUsers).toHaveBeenCalledWith(
      [borrower.id],
      'BookIssued',
      `Book issued: ${book.title}`,
      'Due on 2026-02-08.',
      { loanId: loan.id },
    );
    expect(loanVisibleInCallback).toBe(loan.id);
  });

  it('does not roll back an issue when notifications fail', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    await createStudentPolicy({ maxBooks: 2, loanDays: 7 });
    const { copy } = await createBookWithCopy('IT-ACC-013');
    notifications.notifyUsers.mockRejectedValue(
      new Error('push provider down'),
    );

    const now = new Date('2026-05-01T04:30:00.000Z');
    const loan = await service.issueLoan(
      { accessionNumber: copy.accessionNumber, borrowerId: borrower.id },
      admin.authId,
      now,
    );

    expect(loan.id).toBeTruthy();
    const stored = await prisma.bookLoan.findUniqueOrThrow({
      where: { id: loan.id },
    });
    expect(stored.returnedAt).toBeNull();
    expect(logger.warn).toHaveBeenCalled();
  });

  it('lets a librarian find students outside their sections and other teachers, and denies non-staff', async () => {
    const sectionA = await seedSection({
      name: '1-SCI-A',
      className: '1',
      label: '2026-27',
    });
    const sectionB = await seedSection({
      name: '2-COM-B',
      className: '2',
      label: '2027-28',
    });
    const librarian = await seedUser({
      role: 'Teacher',
      name: 'Library Teacher',
      isLibrarian: true,
    });
    // The librarian's own section is A, but borrowers can come from any section.
    await prisma.section.update({
      where: { id: sectionA.id },
      data: { classTeacherId: librarian.id },
    });
    const farStudent = await seedUser({
      role: 'Student',
      name: 'Faraway Student',
      sectionId: sectionB.id,
    });
    await seedUser({
      role: 'Student',
      name: 'Another Student',
      sectionId: sectionA.id,
    });
    const otherTeacher = await seedUser({
      role: 'Teacher',
      name: 'Another Teacher',
    });
    const inactiveStudent = await seedUser({
      role: 'Student',
      name: 'Inactive Student',
      isActive: false,
      sectionId: sectionB.id,
    });
    const admin = await seedUser({ role: 'Admin', name: 'Not A Borrower' });

    let currentActor: {
      userId: string;
      authId: string;
      role: Role;
    } | null = null;

    const moduleRef = await Test.createTestingModule({
      controllers: [LibraryController],
      providers: [
        { provide: LibraryService, useValue: service },
        { provide: PrismaService, useValue: prisma },
        LibraryGuard,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<{
            user?: typeof currentActor;
          }>();
          req.user = currentActor;
          return true;
        },
      })
      .compile();
    const app = moduleRef.createNestApplication();
    const server = (): Server => app.getHttpServer() as Server;
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    type BorrowerBody = {
      items: Array<{
        userId: string;
        authId: string | null;
        name: string | null;
        role: string;
        section: Record<string, unknown> | null;
      }>;
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    };

    try {
      currentActor = {
        userId: librarian.id,
        authId: librarian.authId,
        role: 'Teacher',
      };

      const studentRes = await request(server())
        .get('/library/borrowers')
        .query({ search: 'Faraway' })
        .expect(200);
      const studentBody = studentRes.body as BorrowerBody;
      expect(studentBody).toMatchObject({
        total: 1,
        page: 1,
        pageSize: 20,
        totalPages: 1,
      });
      expect(studentBody.items).toEqual([
        {
          userId: farStudent.id,
          authId: farStudent.authId,
          name: farStudent.name,
          role: 'Student',
          section: {
            id: sectionB.id,
            name: '2-COM-B',
            className: '2',
            academicYearLabel: '2027-28',
          },
        },
      ]);

      const teacherRes = await request(server())
        .get('/library/borrowers')
        .query({ search: 'Another Teacher' })
        .expect(200);
      const teacherBody = teacherRes.body as BorrowerBody;
      expect(teacherBody.items).toEqual([
        {
          userId: otherTeacher.id,
          authId: otherTeacher.authId,
          name: otherTeacher.name,
          role: 'Teacher',
          section: null,
        },
      ]);

      const allRes = await request(server())
        .get('/library/borrowers')
        .expect(200);
      const allBody = allRes.body as BorrowerBody;
      const allIds = allBody.items.map((item) => item.userId);
      expect(allIds).toContain(farStudent.id);
      expect(allIds).toContain(otherTeacher.id);
      expect(allIds).not.toContain(inactiveStudent.id);
      expect(allIds).not.toContain(admin.id);
      expect(allBody.items.every((item) => item.role !== 'Admin')).toBe(true);

      await request(server())
        .get('/library/borrowers')
        .query({ page: 0 })
        .expect(400);

      const normalTeacher = await seedUser({
        role: 'Teacher',
        name: 'Normal Teacher',
      });
      currentActor = {
        userId: normalTeacher.id,
        authId: normalTeacher.authId,
        role: 'Teacher',
      };
      await request(server()).get('/library/borrowers').expect(403);

      currentActor = {
        userId: farStudent.id,
        authId: farStudent.authId,
        role: 'Student',
      };
      await request(server()).get('/library/borrowers').expect(403);

      currentActor = {
        userId: admin.id,
        authId: admin.authId,
        role: 'Admin',
      };
      await request(server()).get('/library/borrowers').expect(403);
      await request(server())
        .post('/library/loans')
        .send({
          accessionNumber: 'IT-ACC-007',
          borrowerId: farStudent.id,
        })
        .expect(403);
    } finally {
      await app.close();
    }
  });

  it('rejects a lost-book amount that is missing when the copy has no price', async () => {
    const admin = await seedUser({ role: 'Admin' });
    const borrower = await seedUser();
    await createStudentPolicy({ maxBooks: 2, loanDays: 7 });
    const { copy } = await createBookWithCopy('IT-ACC-014');

    const loan = await service.issueLoan(
      { accessionNumber: copy.accessionNumber, borrowerId: borrower.id },
      admin.authId,
      new Date('2026-06-01T04:30:00.000Z'),
    );

    await expect(
      service.markLoanLost(loan.id, {}, admin.authId),
    ).rejects.toBeInstanceOf(BadRequestException);

    const stillActive = await prisma.bookLoan.findUniqueOrThrow({
      where: { id: loan.id },
    });
    expect(stillActive.returnedAt).toBeNull();
  });
});
