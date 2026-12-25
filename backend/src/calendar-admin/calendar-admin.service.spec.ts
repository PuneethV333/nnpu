import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { AttendanceStatus, DayType } from '@/generated/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import {
  AttendanceRedisService,
  CalendarRedisService,
} from '@/redis/redis.service';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';
import { CalendarAdminService } from './calendar-admin.service';
import type { UpdateCalendarDayDto } from './dto/update-calendar-day.dto';

const utc = (date: string) => new Date(`${date}T00:00:00.000Z`);

type CreateManyArg = {
  data: { date: Date; type: DayType; label: string | null }[];
  skipDuplicates?: boolean;
};

type UpdateManyArg = {
  where: { date: { in: Date[] } };
  data: { type: DayType; label: string | null };
};

const yearDays = (
  year: number,
): { date: string; type: DayType; label?: string | null }[] => {
  const days: { date: string; type: DayType; label?: string | null }[] = [];
  const cursor = new Date(Date.UTC(year, 0, 1));

  while (cursor.getUTCFullYear() === year) {
    days.push({
      date: cursor.toISOString().slice(0, 10),
      type: DayType.Working,
      label: null,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return days;
};

describe('CalendarAdminService', () => {
  let service: CalendarAdminService;
  let prisma: {
    academicCalendarDay: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      upsert: jest.Mock;
      createMany: jest.Mock;
      updateMany: jest.Mock;
    };
    attendance: { findMany: jest.Mock };
    user: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let redis: { delPattern: jest.Mock };
  let logger: {
    log: jest.Mock;
    warn: jest.Mock;
    error: jest.Mock;
    verbose: jest.Mock;
  };
  let notifyUsers: jest.Mock;

  const createManyCalls = (): CreateManyArg[] =>
    (prisma.academicCalendarDay.createMany.mock.calls as [CreateManyArg][]).map(
      (call) => call[0],
    );

  const updateManyCalls = (): UpdateManyArg[] =>
    (prisma.academicCalendarDay.updateMany.mock.calls as [UpdateManyArg][]).map(
      (call) => call[0],
    );

  beforeEach(async () => {
    prisma = {
      academicCalendarDay: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({}),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      attendance: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    redis = { delPattern: jest.fn().mockResolvedValue(1) };
    logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      verbose: jest.fn(),
    };
    notifyUsers = jest.fn().mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CalendarAdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: CalendarRedisService, useValue: redis },
        { provide: AttendanceRedisService, useValue: redis },
        {
          provide: NotificationService,
          useValue: { notifyUsers },
        },
        { provide: LoggerService, useValue: logger },
      ],
    }).compile();

    service = module.get(CalendarAdminService);
  });

  describe('updateYear', () => {
    it('writes a full non-leap year of missing rows in one 30s transaction', async () => {
      const days = yearDays(2026);
      expect(days).toHaveLength(365);

      const result = await service.updateYear(2026, { days });

      expect(result).toEqual({
        year: 2026,
        received: 365,
        created: 365,
        updated: 0,
        unchanged: 0,
        daysInYear: 365,
        daysWithoutRow: 0,
      });
      expect(prisma.academicCalendarDay.createMany).toHaveBeenCalledTimes(1);
      expect(createManyCalls()[0].data).toHaveLength(365);
      expect(createManyCalls()[0].skipDuplicates).toBe(true);
      expect(prisma.academicCalendarDay.updateMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Array), {
        timeout: 30_000,
      });
      expect(redis.delPattern).toHaveBeenCalledWith('calendar:range:v2:*');
      expect(redis.delPattern).toHaveBeenCalledWith('attendance:*');
    });

    it('counts 366 days for a leap year', async () => {
      const days = yearDays(2024);
      expect(days).toHaveLength(366);

      const result = await service.updateYear(2024, { days });

      expect(result.daysInYear).toBe(366);
      expect(result.created).toBe(366);
      expect(result.daysWithoutRow).toBe(0);
    });

    it('writes only changed and missing rows and reports counts', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([
        { date: utc('2026-01-01'), type: DayType.Working, label: null },
        { date: utc('2026-01-02'), type: DayType.Holiday, label: null },
        { date: utc('2026-01-03'), type: DayType.Holiday, label: 'Old' },
        { date: utc('2026-01-05'), type: DayType.Working, label: null },
      ]);

      const result = await service.updateYear(2026, {
        days: [
          { date: '2026-01-01', type: DayType.Working, label: null },
          { date: '2026-01-02', type: DayType.Holiday, label: '  New  ' },
          { date: '2026-01-03', type: DayType.Holiday, label: '   ' },
          { date: '2026-01-04', type: DayType.Working, label: null },
        ],
      });

      expect(result).toEqual({
        year: 2026,
        received: 4,
        created: 1,
        updated: 2,
        unchanged: 1,
        daysInYear: 365,
        daysWithoutRow: 360,
      });
      expect(prisma.academicCalendarDay.createMany).toHaveBeenCalledTimes(1);
      expect(createManyCalls()[0]).toEqual({
        data: [{ date: utc('2026-01-04'), type: DayType.Working, label: null }],
        skipDuplicates: true,
      });

      const updates = updateManyCalls();
      expect(updates).toHaveLength(2);
      expect(updates).toContainEqual({
        where: { date: { in: [utc('2026-01-02')] } },
        data: { type: DayType.Holiday, label: 'New' },
      });
      expect(updates).toContainEqual({
        where: { date: { in: [utc('2026-01-03')] } },
        data: { type: DayType.Holiday, label: null },
      });
      expect(prisma.attendance.findMany).not.toHaveBeenCalled();
      expect(redis.delPattern).toHaveBeenCalledWith('calendar:range:v2:*');
    });

    it('clears the label with null or an empty string', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([
        { date: utc('2026-01-01'), type: DayType.Holiday, label: 'Old A' },
        { date: utc('2026-01-02'), type: DayType.Holiday, label: 'Old B' },
      ]);

      await service.updateYear(2026, {
        days: [
          { date: '2026-01-01', type: DayType.Holiday, label: null },
          { date: '2026-01-02', type: DayType.Holiday, label: '' },
        ],
      });

      const updates = updateManyCalls();
      expect(updates).toEqual([
        {
          where: { date: { in: [utc('2026-01-01'), utc('2026-01-02')] } },
          data: { type: DayType.Holiday, label: null },
        },
      ]);
    });

    it('does not open a transaction or clear cache when nothing changed', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([
        { date: utc('2026-01-01'), type: DayType.Working, label: null },
      ]);

      const result = await service.updateYear(2026, {
        days: [{ date: '2026-01-01', type: DayType.Working, label: null }],
      });

      expect(result).toEqual({
        year: 2026,
        received: 1,
        created: 0,
        updated: 0,
        unchanged: 1,
        daysInYear: 365,
        daysWithoutRow: 364,
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(redis.delPattern).not.toHaveBeenCalled();
    });

    it('rejects duplicate dates and names both indexes', async () => {
      const promise = service.updateYear(2026, {
        days: [
          { date: '2026-01-01', type: DayType.Working, label: null },
          { date: '2026-01-01', type: DayType.Holiday, label: null },
        ],
      });

      await expect(promise).rejects.toThrow(
        /days\[1\].*duplicate date "2026-01-01".*days\[0\]/,
      );
      expect(prisma.academicCalendarDay.findMany).not.toHaveBeenCalled();
    });

    it('rejects a date outside the requested year, naming the index', async () => {
      await expect(
        service.updateYear(2026, {
          days: [{ date: '2027-01-01', type: DayType.Working, label: null }],
        }),
      ).rejects.toThrow(/days\[0\].*2027-01-01.*outside year 2026/);
      expect(prisma.academicCalendarDay.findMany).not.toHaveBeenCalled();
    });

    it.each(['2026-02-30', '2026-13-01', '2026-00-10', '2026-04-31'])(
      'rejects non-existent calendar date %s, naming the index',
      async (date) => {
        await expect(
          service.updateYear(2026, {
            days: [{ date, type: DayType.Working, label: null }],
          }),
        ).rejects.toThrow(/days\[0\].*not a valid calendar date/);
        expect(prisma.academicCalendarDay.findMany).not.toHaveBeenCalled();
      },
    );

    it('accepts a real leap day', async () => {
      await expect(
        service.updateYear(2024, {
          days: [{ date: '2024-02-29', type: DayType.Working, label: null }],
        }),
      ).resolves.toBeDefined();
    });

    it('rejects an invalid DayType, naming the index', async () => {
      await expect(
        service.updateYear(2026, {
          days: [
            {
              date: '2026-01-01',
              type: 'NotADay' as unknown as DayType,
              label: null,
            },
          ],
        }),
      ).rejects.toThrow(/days\[0\].*DayType/);
      expect(prisma.academicCalendarDay.findMany).not.toHaveBeenCalled();
    });

    it('409s and writes nothing when a Working day with marked attendance becomes non-Working', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([
        { date: utc('2026-01-05'), type: DayType.Working, label: null },
        { date: utc('2026-01-06'), type: DayType.Working, label: null },
      ]);
      prisma.attendance.findMany.mockResolvedValue([
        { date: utc('2026-01-05') },
      ]);

      const error = await service
        .updateYear(2026, {
          days: [
            { date: '2026-01-05', type: DayType.Holiday, label: 'x' },
            { date: '2026-01-06', type: DayType.Holiday, label: 'y' },
          ],
        })
        .catch((err: unknown) => err);

      expect(error).toBeInstanceOf(ConflictException);
      expect((error as Error).message).toContain('2026-01-05');
      expect((error as Error).message).not.toContain('2026-01-06');
      expect(prisma.attendance.findMany).toHaveBeenCalledWith({
        where: {
          date: { in: [utc('2026-01-05'), utc('2026-01-06')] },
          status: { not: AttendanceStatus.NotMarked },
        },
        select: { date: true },
        distinct: ['date'],
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(redis.delPattern).not.toHaveBeenCalled();
    });

    it('lists at most 10 blocked dates', async () => {
      const dates = Array.from(
        { length: 12 },
        (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}`,
      );
      prisma.academicCalendarDay.findMany.mockResolvedValue(
        dates.map((date) => ({
          date: utc(date),
          type: DayType.Working,
          label: null,
        })),
      );
      prisma.attendance.findMany.mockResolvedValue(
        dates.map((date) => ({ date: utc(date) })),
      );

      const error = await service
        .updateYear(2026, {
          days: dates.map((date) => ({
            date,
            type: DayType.Holiday,
            label: null,
          })),
        })
        .catch((err: unknown) => err);

      expect(error).toBeInstanceOf(ConflictException);
      const message = (error as Error).message;
      expect(message).toContain('2026-01-01');
      expect(message).toContain('2026-01-10');
      expect(message).not.toContain('2026-01-11');
      expect(message).not.toContain('2026-01-12');
    });

    it('does not query attendance for a Working-to-Working label change', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([
        { date: utc('2026-01-05'), type: DayType.Working, label: 'Old' },
      ]);

      await service.updateYear(2026, {
        days: [{ date: '2026-01-05', type: DayType.Working, label: 'New' }],
      });

      expect(prisma.attendance.findMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('allows Working -> non-Working when attendance rows are only NotMarked', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([
        { date: utc('2026-01-05'), type: DayType.Working, label: null },
      ]);
      prisma.attendance.findMany.mockResolvedValue([]);

      const result = await service.updateYear(2026, {
        days: [{ date: '2026-01-05', type: DayType.Holiday, label: null }],
      });

      expect(result.updated).toBe(1);
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(redis.delPattern).toHaveBeenCalledWith('calendar:range:v2:*');
    });

    it('409s when a newly created non-Working day has marked attendance', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([]); // no existing rows
      prisma.attendance.findMany.mockResolvedValue([
        { date: utc('2026-01-05') },
      ]);

      const error = await service
        .updateYear(2026, {
          days: [{ date: '2026-01-05', type: DayType.Holiday, label: 'x' }],
        })
        .catch((err: unknown) => err);

      expect(error).toBeInstanceOf(ConflictException);
      expect((error as Error).message).toContain('2026-01-05');
      expect(prisma.attendance.findMany).toHaveBeenCalledWith({
        where: {
          date: { in: [utc('2026-01-05')] },
          status: { not: AttendanceStatus.NotMarked },
        },
        select: { date: true },
        distinct: ['date'],
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('notifies users when updateYear creates a Holiday', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([]);

      await service.updateYear(2026, {
        days: [{ date: '2026-01-05', type: DayType.Holiday, label: 'x' }],
      });

      expect(notifyUsers).toHaveBeenCalledWith(
        [],
        expect.anything(),
        'Holiday: x',
        '2026-01-05 has been marked as Holiday (x).',
      );
    });

    it('swallows cache-clear failures after a successful write', async () => {
      redis.delPattern.mockRejectedValue(new Error('redis down'));

      const result = await service.updateYear(2026, {
        days: [{ date: '2026-01-01', type: DayType.Working, label: null }],
      });

      expect(result.created).toBe(1);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('redis down'),
      );
    });
  });

  describe('updateDay', () => {
    it('inserts a single day when no row exists', async () => {
      prisma.academicCalendarDay.findUnique.mockResolvedValue(null);

      const dto: UpdateCalendarDayDto = {
        type: DayType.Holiday,
        label: '  Founders Day  ',
      };
      const result = await service.updateDay('2026-06-01', dto);

      expect(result).toEqual({
        date: '2026-06-01',
        type: DayType.Holiday,
        label: 'Founders Day',
      });
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Array), {
        timeout: 30_000,
      });
      expect(prisma.academicCalendarDay.upsert).toHaveBeenCalledWith({
        where: { date: utc('2026-06-01') },
        create: {
          date: utc('2026-06-01'),
          type: DayType.Holiday,
          label: 'Founders Day',
        },
        update: { type: DayType.Holiday, label: 'Founders Day' },
      });
      expect(prisma.attendance.findMany).not.toHaveBeenCalled();
      expect(redis.delPattern).toHaveBeenCalledWith('calendar:range:v2:*');
      expect(redis.delPattern).toHaveBeenCalledWith('attendance:*');
    });

    it('does not write or clear cache when the single day is unchanged', async () => {
      prisma.academicCalendarDay.findUnique.mockResolvedValue({
        type: DayType.Holiday,
        label: 'Founders Day',
      });

      const result = await service.updateDay('2026-06-01', {
        type: DayType.Holiday,
        label: '  Founders Day  ',
      });

      expect(result).toEqual({
        date: '2026-06-01',
        type: DayType.Holiday,
        label: 'Founders Day',
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(redis.delPattern).not.toHaveBeenCalled();
    });

    it('clears the label with null on a single-day update', async () => {
      prisma.academicCalendarDay.findUnique.mockResolvedValue({
        type: DayType.Holiday,
        label: 'Old',
      });

      const result = await service.updateDay('2026-06-01', {
        type: DayType.Holiday,
        label: null,
      });

      expect(result.label).toBeNull();
      expect(prisma.academicCalendarDay.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: { type: DayType.Holiday, label: null },
        }),
      );
    });

    it('409s single-day Working -> non-Working when attendance is marked', async () => {
      prisma.academicCalendarDay.findUnique.mockResolvedValue({
        type: DayType.Working,
        label: null,
      });
      prisma.attendance.findMany.mockResolvedValue([
        { date: utc('2026-06-01') },
      ]);

      const error = await service
        .updateDay('2026-06-01', { type: DayType.Holiday, label: null })
        .catch((err: unknown) => err);

      expect(error).toBeInstanceOf(ConflictException);
      expect((error as Error).message).toContain('2026-06-01');
      expect(prisma.attendance.findMany).toHaveBeenCalledWith({
        where: {
          date: { in: [utc('2026-06-01')] },
          status: { not: AttendanceStatus.NotMarked },
        },
        select: { date: true },
        distinct: ['date'],
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(redis.delPattern).not.toHaveBeenCalled();
    });

    it('rejects an invalid date or type before querying', async () => {
      await expect(
        service.updateDay('2026-02-30', {
          type: DayType.Holiday,
          label: null,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.updateDay('2026-06-01', {
          type: 'NotADay' as unknown as DayType,
          label: null,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.academicCalendarDay.findUnique).not.toHaveBeenCalled();
    });
  });
});
