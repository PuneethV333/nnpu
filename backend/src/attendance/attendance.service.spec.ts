/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { AttendanceRedisService } from '@/redis/redis.service';
import { NotificationService } from '@/notification/notification.service';
import { zonedToday } from '@/common/utils/date.util';
import type { MarkAttendanceDto } from './dto/mark-attendance.dto';
import type { AttendanceStatus } from '@/generated/prisma';
import { AppConstants } from '@/common/constants/app.constants';

const WORKING_DAY = { date: new Date(), type: 'Working', label: null };

const mockAppConstants = {
  attendanceEditGraceDays: 1,
  defaultPassword: 'nnpu123',
  unlinkedPendingTtlMs: 120_000,
  linkedPendingTtlMs: 1_800_000,
};

describe('AttendanceService', () => {
  let service: AttendanceService;
  let prisma: jest.Mocked<PrismaService>;

  const buildModule = async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceService,
        {
          provide: PrismaService,
          useValue: {
            auth: { findUnique: jest.fn() },
            section: { findFirst: jest.fn() },
            academicCalendarDay: { findUnique: jest.fn() },
            academicYear: {
              findFirst: jest.fn().mockResolvedValue({ id: 'ay-current' }),
            },
            user: { findMany: jest.fn() },
            attendance: {
              findMany: jest.fn(),
              createMany: jest.fn(),
              updateMany: jest.fn(),
              upsert: jest.fn(),
            },
            $transaction: jest.fn(),
          },
        },
        {
          provide: LoggerService,
          useValue: {
            log: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
            verbose: jest.fn(),
          },
        },
        {
          provide: AttendanceRedisService,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn(),
            delPattern: jest.fn(),
          },
        },
        {
          provide: NotificationService,
          useValue: { notifyUsers: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: AppConstants,
          useValue: mockAppConstants,
        },
      ],
    }).compile();

    service = module.get(AttendanceService);
    prisma = module.get(PrismaService);
  };

  beforeEach(async () => {
    await buildModule();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('section authorization', () => {
    const asTeacher = () =>
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });

    it.each([
      ['undefined', undefined],
      ['null', null],
      ['empty string', ''],
      ['whitespace', '   '],
    ])(
      'refuses a %s sectionId instead of querying without a section filter',
      async (_label, sectionId) => {
        asTeacher();

        // Prisma drops `undefined` from a `where` clause, so before this guard
        // `findFirst({ where: { id: undefined, OR: [...] } })` matched any
        // section the teacher taught, passed, and the subsequent user query ran
        // unfiltered — returning every student in the school.
        await expect(
          service.getRoster(
            sectionId as unknown as string,
            '2026-08-01',
            'auth-1',
          ),
        ).rejects.toBeInstanceOf(BadRequestException);

        expect(prisma.section.findFirst).not.toHaveBeenCalled();
        expect(prisma.user.findMany).not.toHaveBeenCalled();
      },
    );

    it('allows a teacher who is not assigned to the section to load the roster', async () => {
      asTeacher();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue(
        WORKING_DAY,
      );
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        {
          id: 's1',
          details: { name: 'Asha', profilePic: null },
          studentAttendances: [],
        },
      ]);

      // Attendance is a shared duty — covering for an absent class teacher
      // must not be blocked by the class-teacher / subject-teacher rule that
      // still governs marks and fees.
      const result = await service.getRoster(
        'section-9',
        '2026-08-01',
        'auth-1',
      );

      expect(result.source).toBe('db');
      expect(prisma.section.findFirst).not.toHaveBeenCalled();
    });

    it('rejects a caller with no teaching role before the roster cache is read', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'student-1',
        user: { role: 'Student' },
      });
      (prisma.section.findFirst as jest.Mock).mockResolvedValue(null);
      const redisGet = jest
        .fn()
        .mockResolvedValue([
          { studentId: 'someone-else', name: 'Someone Else' },
        ]);
      (service as unknown as { redis: AttendanceRedisService }).redis.get =
        redisGet;

      await expect(
        service.getRoster('section-9', '2026-08-01', 'auth-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // Authorization must run before the cache is consulted.
      expect(redisGet).not.toHaveBeenCalled();
    });

    it('allows a teacher who is not assigned to the section to mark', async () => {
      asTeacher();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue(
        WORKING_DAY,
      );
      (prisma.user.findMany as jest.Mock).mockResolvedValue([{ id: 's1' }]);
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue([]);

      await service.markAttendance(
        {
          sectionId: 'section-9',
          date: zonedToday().toISOString().slice(0, 10),
          entries: [{ studentId: 's1', status: 'Present' }],
        } as never,
        'auth-1',
      );

      expect(prisma.section.findFirst).not.toHaveBeenCalled();
      expect(prisma.attendance.createMany).toHaveBeenCalled();
    });

    it('allows a teacher who is not assigned to the section to read status', async () => {
      asTeacher();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue(
        WORKING_DAY,
      );
      (prisma.user.findMany as jest.Mock).mockResolvedValue([{ id: 's1' }]);
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue([]);

      const status = await service.getAttendanceStatus(
        'section-9',
        '2026-08-01',
        'auth-1',
      );

      expect(prisma.section.findFirst).not.toHaveBeenCalled();
      expect(status.isMarked).toBe(false);
    });

    it('throws Unauthorized when the auth record does not exist', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.getRoster('section-1', '2026-08-01', 'ghost'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('returns the mapped roster for a teacher', async () => {
      asTeacher();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue(
        WORKING_DAY,
      );
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        {
          id: 's1',
          details: { name: 'Asha', profilePic: null },
          studentAttendances: [
            {
              id: 'att-1',
              status: 'NotMarked',
              markedById: null,
              markedAt: null,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          ],
        },
      ]);

      const result = await service.getRoster(
        'section-1',
        '2026-08-01',
        'auth-1',
      );

      expect(result.source).toBe('db');
      expect(result.data).toHaveLength(1);
      expect(result.data[0].status).toBe('NotMarked');
      expect(result.data[0].name).toBe('Asha');
    });

    it('lets an Admin through without a section lookup', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'admin-1',
        user: { role: 'Admin' },
      });
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue(
        WORKING_DAY,
      );
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        {
          id: 's1',
          details: { name: 'Asha', profilePic: null },
          studentAttendances: [],
        },
      ]);

      await service.getRoster('section-1', '2026-08-01', 'auth-1');

      expect(prisma.section.findFirst).not.toHaveBeenCalled();
    });

    it('still rejects marking on a non-working day after authorization passes', async () => {
      asTeacher();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        date: new Date(),
        type: 'Holiday',
        label: 'Independence Day',
      });

      await expect(
        service.getRoster('section-1', '2026-08-01', 'auth-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a cached roster when the day was switched to Holiday', async () => {
      asTeacher();
      const redisGet = jest
        .fn()
        .mockResolvedValue([{ studentId: 's1', name: 'Asha' }]);
      (service as unknown as { redis: AttendanceRedisService }).redis.get =
        redisGet;
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        date: new Date('2026-08-01'),
        type: 'Holiday',
        label: 'Independence Day',
      });

      await expect(
        service.getRoster('section-1', '2026-08-01', 'auth-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      // The calendar check must run before the roster cache is consulted so a
      // holiday override takes effect immediately instead of waiting for TTL.
      expect(redisGet).not.toHaveBeenCalled();
    });

    it('serves a cached roster on a Working day after the calendar check', async () => {
      asTeacher();
      const cachedRoster = [
        {
          id: 'att-1',
          studentId: 's1',
          sectionId: 'section-1',
          date: new Date('2026-08-01'),
          status: 'NotMarked',
          markedById: null,
          markedAt: null,
          name: 'Asha',
          profilePic: null,
        },
      ];
      (service as unknown as { redis: AttendanceRedisService }).redis.get = jest
        .fn()
        .mockResolvedValue(cachedRoster);
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        date: new Date('2026-08-01'),
        type: 'Working',
        label: null,
      });

      const result = await service.getRoster(
        'section-1',
        '2026-08-01',
        'auth-1',
      );

      expect(result).toEqual({ data: cachedRoster, source: 'redis' });
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });
  });
  /**
   * The invariant that motivated extracting attendanceEditWindow: the read and
   * write paths must agree about whether a date is editable, in every case.
   */
  describe('getAttendanceStatus / markAttendance lock agreement', () => {
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const today = zonedToday();
    const shift = (days: number) =>
      iso(new Date(today.getTime() + days * 24 * 60 * 60 * 1000));

    const primeRead = (date: string, rows: unknown[]) => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        date: new Date(date),
        type: 'Working',
      });
      (prisma.user.findMany as jest.Mock).mockResolvedValue([{ id: 's1' }]);
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue(rows);
    };

    it.each([
      ['today', 0],
      ['yesterday', -1],
      ['two days ago', -2],
      ['a week ago', -7],
      ['tomorrow', 1],
    ])(
      'reports the same verdict for %s from both endpoints',
      async (_label, offset) => {
        const date = shift(offset);

        // Read path: yesterday marked a long time ago, so a markedAt-based lock
        // would disagree with the calendar-day rule.
        primeRead(date, [
          { studentId: 's1', status: 'Present', markedAt: new Date(0) },
        ]);
        const status = await service.getAttendanceStatus(
          'section-1',
          date,
          'auth-1',
        );

        // Write path.
        (prisma.user.findMany as jest.Mock).mockResolvedValue([{ id: 's1' }]);

        let writeAllowed = true;
        try {
          await service.markAttendance(
            {
              sectionId: 'section-1',
              date,
              entries: [{ studentId: 's1', status: 'Present' }],
            } as never,
            'auth-1',
          );
        } catch {
          writeAllowed = false;
        }

        expect(status.isLocked).toBe(!writeAllowed);
      },
    );

    it('ignores attendance rows for transferred-out or inactive students', async () => {
      const date = shift(-1);
      const activeMarkedAt = new Date('2026-08-01T08:00:00.000Z');
      primeRead(date, [
        {
          studentId: 'current-student',
          status: 'Present',
          markedAt: activeMarkedAt,
        },
        {
          studentId: 'transferred-student',
          status: 'NotMarked',
          markedAt: null,
        },
        {
          studentId: 'deactivated-student',
          status: 'Present',
          markedAt: new Date('2026-07-31T08:00:00.000Z'),
        },
      ]);
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        { id: 'current-student' },
      ]);

      const status = await service.getAttendanceStatus(
        'section-1',
        date,
        'auth-1',
      );

      expect(status.isMarked).toBe(true);
      expect(status.markedAt).toEqual(activeMarkedAt);
      const findManyMock = prisma.attendance.findMany as unknown as jest.Mock<
        unknown,
        [{ where: Record<string, unknown> }]
      >;
      expect(findManyMock.mock.calls[0][0].where).toEqual({
        date: new Date(date),
        studentId: { in: ['current-student'] },
      });
    });

    it('requires attendance rows for every currently active student', async () => {
      const date = shift(-1);
      primeRead(date, [
        {
          studentId: 'student-1',
          status: 'Present',
          markedAt: new Date('2026-08-01T08:00:00.000Z'),
        },
      ]);
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        { id: 'student-1' },
        { id: 'student-2' },
      ]);

      const status = await service.getAttendanceStatus(
        'section-1',
        date,
        'auth-1',
      );

      expect(status.isMarked).toBe(false);
    });
  });

  describe('getRoster currency', () => {
    // Resolved per call: `service` is assigned in beforeEach, so it does not
    // exist yet while this describe body is being evaluated.
    const redis = () =>
      (service as unknown as { redis: AttendanceRedisService }).redis;

    const prime = (date: string) => {
      (redis().get as jest.Mock).mockResolvedValue(null);
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        date: new Date(date),
        type: 'Working',
      });
    };

    // A GET must never seed or re-point rows: no attendance writes may happen.
    const noWrites = () => {
      expect(prisma.attendance.updateMany).not.toHaveBeenCalled();
      expect(prisma.attendance.createMany).not.toHaveBeenCalled();
    };

    const attendanceRow = (
      overrides: Partial<{
        status: AttendanceStatus;
        markedById: string | null;
        markedAt: Date | null;
      }> = {},
    ) => ({
      id: 'att-1',
      status: overrides.status ?? 'NotMarked',
      markedById: overrides.markedById ?? null,
      markedAt: overrides.markedAt ?? null,
      createdAt: new Date('2026-10-04'),
      updatedAt: new Date('2026-10-04'),
    });

    it('lists every current student, left-joined to their attendance row', async () => {
      prime('2026-10-04');
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        {
          id: 's1',
          details: { name: 'Asha', profilePic: null },
          studentAttendances: [attendanceRow({ status: 'Present' })],
        },
        {
          id: 's2',
          details: { name: 'Ben', profilePic: null },
          studentAttendances: [],
        },
      ]);

      const result = await service.getRoster(
        'section-1',
        '2026-10-04',
        'auth-1',
      );

      expect(result.source).toBe('db');
      expect(result.data).toHaveLength(2);
      expect(result.data[0].studentId).toBe('s1');
      expect(result.data[0].status).toBe('Present');
      expect(result.data[0].name).toBe('Asha');
      // A student with no row yet reads as a NotMarked placeholder.
      expect(result.data[1].studentId).toBe('s2');
      expect(result.data[1].status).toBe('NotMarked');
      expect(result.data[1].name).toBe('Ben');
      noWrites();
    });

    it('scopes to current students only — inactive and transferred-out students are excluded', async () => {
      prime('2026-10-04');
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        {
          id: 's1',
          details: { name: 'Asha', profilePic: null },
          studentAttendances: [],
        },
      ]);

      await service.getRoster('section-1', '2026-10-04', 'auth-1');

      const findManyMock = prisma.user.findMany as unknown as jest.Mock<
        unknown,
        [{ where: Record<string, unknown> }]
      >;
      expect(findManyMock.mock.calls[0][0].where).toEqual({
        sectionId: 'section-1',
        role: 'Student',
        isActive: true,
      });
      noWrites();
    });

    it('does not seed or re-point rows — a GET is read-only', async () => {
      prime('2026-10-04');
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        {
          id: 's1',
          details: { name: 'S1', profilePic: null },
          studentAttendances: [],
        },
      ]);

      await service.getRoster('section-1', '2026-10-04', 'auth-1');

      noWrites();
    });

    it('falls back to the cached roster when one exists', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      const cachedRoster = [
        {
          id: 'att-1',
          studentId: 's1',
          sectionId: 'section-1',
          date: new Date('2026-08-01'),
          status: 'NotMarked',
          markedById: null,
          markedAt: null,
          name: 'Asha',
          profilePic: null,
        },
      ];
      (service as unknown as { redis: AttendanceRedisService }).redis.get = jest
        .fn()
        .mockResolvedValue(cachedRoster);
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        date: new Date('2026-08-01'),
        type: 'Working',
        label: null,
      });

      const result = await service.getRoster(
        'section-1',
        '2026-08-01',
        'auth-1',
      );

      expect(result).toEqual({ data: cachedRoster, source: 'redis' });
      expect(prisma.user.findMany).not.toHaveBeenCalled();
      noWrites();
    });
  });

  describe('markAttendance sentinel guard', () => {
    it('refuses a batch containing NotMarked before any write happens', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });

      const dto = {
        sectionId: 'section-1',
        date: '2026-10-04',
        entries: [
          { studentId: 's1', status: 'Present' },
          // Bypasses the DTO to prove the service guards the write itself.
          { studentId: 's2', status: 'NotMarked' },
        ],
      } as unknown as MarkAttendanceDto;

      await expect(
        service.markAttendance(dto, 'auth-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      // Nothing may be written: the upsert would have stamped markedById and
      // markedAt onto a row that reads as unmarked.
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.attendance.upsert).not.toHaveBeenCalled();
    });
  });

  describe('markAttendance date window', () => {
    const asTeacher = () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
    };

    const singleStudent = () => {
      (prisma.user.findMany as jest.Mock).mockResolvedValue([{ id: 's1' }]);
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue([]);
    };

    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const today = zonedToday();
    const shift = (days: number) =>
      iso(new Date(today.getTime() + days * 24 * 60 * 60 * 1000));

    const entry = [{ studentId: 's1', status: 'Present' as const }];

    // Prisma's overloaded `updateMany` signature leaves `mock.calls` untyped.
    // Narrow it once here rather than casting at each assertion.
    type UpdateArgs = [
      { where: Record<string, unknown>; data: Record<string, unknown> },
    ];
    const updateCallArgs = () =>
      (
        prisma.attendance.updateMany as unknown as jest.Mock<
          unknown,
          UpdateArgs
        >
      ).mock.calls.map((c) => c[0]);

    it('rejects a future date', async () => {
      asTeacher();
      singleStudent();

      // The calendar contains every day of the year, so a future *working* day
      // previously passed the Working check and could be marked.
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        type: 'Working',
      });

      await expect(
        service.markAttendance(
          { sectionId: 'section-1', date: shift(1), entries: entry },
          'auth-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.attendance.upsert).not.toHaveBeenCalled();
    });

    it('rejects a date older than the grace window even when never marked', async () => {
      asTeacher();
      singleStudent();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        type: 'Working',
      });

      // Regression: the lock keyed on markedAt, so a past date that had never
      // been marked had no lock at all and stayed editable indefinitely.
      await expect(
        service.markAttendance(
          { sectionId: 'section-1', date: shift(-10), entries: entry },
          'auth-1',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.attendance.updateMany).not.toHaveBeenCalled();
      expect(prisma.attendance.createMany).not.toHaveBeenCalled();
      expect(prisma.attendance.upsert).not.toHaveBeenCalled();
    });

    it('still allows editing yesterday', async () => {
      asTeacher();
      singleStudent();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        type: 'Working',
      });

      await service.markAttendance(
        { sectionId: 'section-1', date: shift(-1), entries: entry },
        'auth-1',
      );

      expect(prisma.attendance.createMany).toHaveBeenCalled();
      expect(prisma.attendance.upsert).not.toHaveBeenCalled();
    });

    it('writes a full section in a handful of statements, not one per student', async () => {
      // A section holds 125 students. One upsert each inside a single
      // interactive transaction exceeded the 5000ms default against a remote
      // database and made marking attendance impossible. The number of
      // statements sent must not scale with the size of the section.
      asTeacher();
      const students = Array.from({ length: 125 }, (_, i) => ({ id: `s${i}` }));
      (prisma.user.findMany as jest.Mock).mockResolvedValue(students);

      const entries = students.map((s, i) => ({
        studentId: s.id,
        // Three distinct statuses, so three update groups.
        status: (['Present', 'Absent', 'Late'] as const)[i % 3],
      }));
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue(
        entries.slice(0, 100).map((e) => ({ studentId: e.studentId })),
      );
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        type: 'Working',
      });

      await service.markAttendance(
        { sectionId: 'section-1', date: shift(0), entries },
        'auth-1',
      );

      // 3 updateMany calls (one per status) + 1 createMany for the 25 new
      // rows = 4 statements, and one upsert per student = none.
      expect(prisma.attendance.updateMany).toHaveBeenCalledTimes(3);
      expect(prisma.attendance.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.attendance.upsert).not.toHaveBeenCalled();

      // The 25 students with no existing row are the ones inserted.
      const createArgs = (
        prisma.attendance.createMany as unknown as jest.Mock<
          unknown,
          [{ data: unknown[] }]
        >
      ).mock.calls[0][0];
      expect(createArgs.data).toHaveLength(25);

      // The insert half is still one transaction, and with a real budget.
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      type TxArgs = [unknown[], { timeout: number; maxWait: number }];
      const txCalls = (
        prisma.$transaction as unknown as jest.Mock<unknown, TxArgs>
      ).mock.calls[0];
      expect(txCalls[0]).toHaveLength(4);
      expect(txCalls[1].timeout).toEqual(expect.any(Number));
      expect(txCalls[1].maxWait).toEqual(expect.any(Number));
    });

    it('reassigns sectionId when a transferred student is re-marked', async () => {
      asTeacher();
      singleStudent();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        type: 'Working',
      });
      // Row already exists from the student's previous section.
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue([
        { studentId: 's1', markedAt: new Date('2026-01-01T00:00:00.000Z') },
      ]);

      await service.markAttendance(
        { sectionId: 'section-1', date: shift(0), entries: entry },
        'auth-1',
      );

      // The row already exists, so this must go down the update path, not the
      // insert path — and markedAt must be left alone so the original marking
      // time survives a re-mark.
      const updateArg = updateCallArgs()[0];
      expect(updateArg.where.studentId).toEqual({ in: ['s1'] });
      expect(prisma.attendance.createMany).not.toHaveBeenCalled();

      // The unique key is [studentId, date] and never mentions the section, so
      // without reassignment the row kept pointing at the old section.
      expect(updateArg.data.sectionId).toBe('section-1');
      expect(updateArg.data).not.toHaveProperty('markedAt');
    });

    it('stamps markedAt on a row the seeding cron created without one', async () => {
      asTeacher();
      singleStudent();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        type: 'Working',
      });
      // The cron inserts rows carrying only a date: no status, no markedAt.
      // The first time a teacher actually marks such a row it must gain a
      // marking time, or the UI shows the day as never marked.
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue([
        { studentId: 's1', markedAt: null },
      ]);

      await service.markAttendance(
        { sectionId: 'section-1', date: shift(0), entries: entry },
        'auth-1',
      );

      const stamped = updateCallArgs().find((a) => Boolean(a.data.markedAt));
      expect(stamped).toBeDefined();
      expect(stamped?.data.markedAt).toBeInstanceOf(Date);
    });

    it('never rewrites markedAt on a row that already has one', async () => {
      asTeacher();
      singleStudent();
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        type: 'Working',
      });
      const original = new Date('2026-01-01T00:00:00.000Z');
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue([
        { studentId: 's1', markedAt: original },
      ]);

      await service.markAttendance(
        { sectionId: 'section-1', date: shift(0), entries: entry },
        'auth-1',
      );

      // The row was already marked, so its marking time is part of the record
      // and a correction to the status must not move it.
      for (const args of updateCallArgs()) {
        expect(args.data).not.toHaveProperty('markedAt');
      }
    });
  });

  describe('markAttendance notifications', () => {
    const notifyUsers = () =>
      (service as unknown as { notifications: NotificationService })
        .notifications.notifyUsers as unknown as jest.Mock;

    const date = zonedToday().toISOString().slice(0, 10);

    const prime = (
      existingRows: Array<Record<string, unknown>>,
      ids: string[],
    ) => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue({
        type: 'Working',
      });
      (prisma.user.findMany as jest.Mock).mockResolvedValue(
        ids.map((id) => ({ id })),
      );
      (prisma.attendance.findMany as jest.Mock).mockResolvedValue(existingRows);
    };

    it('notifies only students whose status changed or who had no row yet', async () => {
      prime(
        [
          { studentId: 's1', status: 'Present' },
          { studentId: 's2', status: 'Present' },
          { studentId: 's4', status: 'NotMarked', markedAt: null },
        ],
        ['s1', 's2', 's3', 's4'],
      );

      await service.markAttendance(
        {
          sectionId: 'section-1',
          date,
          entries: [
            { studentId: 's1', status: 'Present' },
            { studentId: 's2', status: 'Absent' },
            { studentId: 's3', status: 'Late' },
            { studentId: 's4', status: 'Present' },
          ],
        } as never,
        'auth-1',
      );

      expect(notifyUsers()).toHaveBeenCalledTimes(1);
      expect(notifyUsers()).toHaveBeenCalledWith(
        ['s2', 's3', 's4'],
        'AttendanceUpdated',
        'Attendance Updated',
        `Your attendance for ${date} has been updated.`,
      );
    });

    it('sends no notification when every submitted status is unchanged', async () => {
      prime(
        [
          { studentId: 's1', status: 'Present' },
          { studentId: 's2', status: 'Absent' },
        ],
        ['s1', 's2'],
      );

      await service.markAttendance(
        {
          sectionId: 'section-1',
          date,
          entries: [
            { studentId: 's1', status: 'Present' },
            { studentId: 's2', status: 'Absent' },
          ],
        } as never,
        'auth-1',
      );

      expect(notifyUsers()).not.toHaveBeenCalled();
    });
  });
});

describe('AttendanceService.seedDailyAttendance', () => {
  let service: AttendanceService;
  let prisma: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceService,
        {
          provide: PrismaService,
          useValue: {
            auth: { findUnique: jest.fn() },
            section: { findFirst: jest.fn() },
            academicCalendarDay: { findUnique: jest.fn() },
            academicYear: {
              findFirst: jest.fn().mockResolvedValue({ id: 'ay-current' }),
            },
            user: { findMany: jest.fn() },
            attendance: {
              findMany: jest.fn(),
              createMany: jest.fn(),
              updateMany: jest.fn(),
              upsert: jest.fn(),
            },
            $transaction: jest.fn(),
          },
        },
        {
          provide: LoggerService,
          useValue: {
            log: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
            verbose: jest.fn(),
          },
        },
        {
          provide: AttendanceRedisService,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn(),
            delPattern: jest.fn(),
          },
        },
        {
          provide: NotificationService,
          useValue: { notifyUsers: jest.fn().mockResolvedValue(undefined) },
        },
        { provide: AppConstants, useValue: mockAppConstants },
      ],
    }).compile();

    service = module.get(AttendanceService);
    prisma = module.get(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('seeds only active students placed in the current academic year', async () => {
    (prisma.academicCalendarDay.findUnique as jest.Mock).mockResolvedValue(
      WORKING_DAY,
    );
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      { id: 's1', sectionId: 'sec-1' },
    ]);
    (prisma.attendance.createMany as jest.Mock).mockResolvedValue({ count: 1 });

    await service.seedDailyAttendance();

    const findMany = prisma.user.findMany as unknown as jest.Mock<
      unknown,
      [{ where: { role?: string; section?: { academicYearId?: string } } }]
    >;
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      role: 'Student',
      isActive: true,
      section: { academicYearId: 'ay-current' },
    });
    expect(prisma.attendance.createMany).toHaveBeenCalledWith({
      data: [
        {
          studentId: 's1',
          sectionId: 'sec-1',
          date: zonedToday(),
        },
      ],
      skipDuplicates: true,
    });
  });
});
