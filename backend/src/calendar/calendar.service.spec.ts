import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CalendarService } from './calendar.service';
import { PrismaService } from '@/prisma/prisma.service';
import { CalendarRedisService } from '@/redis/redis.service';
import { LoggerService } from '@/logger/logger.service';
import { CalendarAdminService } from '@/calendar-admin/calendar-admin.service';
import type { GenerateCalendarDto } from './dto/generate-calendar.dto';

type CalendarRow = {
  date: Date;
  type: string;
  label: string | null;
};

type FindManyArg = {
  where: { date: { gte: Date; lte: Date } };
  select?: unknown;
};

describe('CalendarService', () => {
  let service: CalendarService;
  let prisma: {
    academicCalendarDay: {
      findMany: jest.Mock<Promise<CalendarRow[]>, [FindManyArg]>;
    };
  };
  let redis: {
    get: jest.Mock<Promise<null>, [string]>;
    set: jest.Mock<Promise<unknown>, [string, unknown]>;
  };
  let calendarAdminService: {
    updateYear: jest.Mock;
    updateDay: jest.Mock;
  };

  const dto = (
    overrides: GenerateCalendarDto['overrides'] = [],
  ): GenerateCalendarDto => ({
    year: 2026,
    overrides,
  });

  /** Type of the day the service passed to CalendarAdminService.updateYear. */
  const decidedTypes = (): Map<string, string> => {
    const map = new Map<string, string>();
    const lastCall = calendarAdminService.updateYear.mock.calls.at(-1) as
      | [
          number,
          { days: Array<{ date: string; type: string; label?: string }> },
        ]
      | undefined;
    for (const day of lastCall?.[1].days ?? []) {
      map.set(day.date, day.type);
    }
    return map;
  };

  beforeEach(async () => {
    // Note: @types/jest@30 generics are <TReturn, TArgs extends any[]>.
    // mockImplementation returns `this`, so chaining keeps the generic types
    // (whereas mockResolvedValue resolves to an untyped overload).
    prisma = {
      academicCalendarDay: {
        findMany: jest
          .fn<Promise<CalendarRow[]>, [FindManyArg]>()
          .mockImplementation(() => Promise.resolve([])),
      },
    };
    redis = {
      get: jest
        .fn<Promise<null>, [string]>()
        .mockImplementation(() => Promise.resolve(null)),
      set: jest
        .fn<Promise<unknown>, [string, unknown]>()
        .mockImplementation(() => Promise.resolve('OK')),
    };
    calendarAdminService = {
      updateYear: jest.fn().mockResolvedValue({
        year: 2026,
        received: 365,
        created: 365,
        updated: 0,
        unchanged: 0,
        daysInYear: 365,
        daysWithoutRow: 0,
      }),
      updateDay: jest.fn().mockResolvedValue({
        date: '2026-01-07',
        type: 'Holiday',
        label: 'Founder Day',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CalendarService,
        { provide: PrismaService, useValue: prisma },
        { provide: CalendarRedisService, useValue: redis },
        { provide: CalendarAdminService, useValue: calendarAdminService },
        {
          provide: LoggerService,
          useValue: {
            log: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
            verbose: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(CalendarService);
  });

  describe('Saturday is a working day', () => {
    it('marks Saturday as Working', async () => {
      await service.generateYear(dto());

      // 2026-01-03 is a Saturday.
      expect(decidedTypes().get('2026-01-03')).toBe('Working');
    });

    it('keeps Sunday as Weekend', async () => {
      await service.generateYear(dto());

      // 2026-01-04 is a Sunday.
      expect(decidedTypes().get('2026-01-04')).toBe('Weekend');
    });

    it('keeps weekdays as Working', async () => {
      await service.generateYear(dto());

      expect(decidedTypes().get('2026-01-05')).toBe('Working'); // Monday
    });
  });

  describe('generateYear preserves curated days', () => {
    it('keeps an existing manual override instead of overwriting it', async () => {
      // Regression: the upsert wrote freshly computed defaults over every row,
      // so regenerating a year silently discarded admin overrides.
      prisma.academicCalendarDay.findMany.mockResolvedValue([
        {
          date: new Date('2026-01-07T00:00:00.000Z'),
          type: 'Holiday',
          label: 'Founder Day',
        },
      ]);

      await service.generateYear(dto());

      expect(decidedTypes().get('2026-01-07')).toBe('Holiday');
    });

    it('lets a request override win over an existing row', async () => {
      prisma.academicCalendarDay.findMany.mockResolvedValue([
        {
          date: new Date('2026-01-07T00:00:00.000Z'),
          type: 'Working',
          label: null,
        },
      ]);

      await service.generateYear(
        dto([{ date: '2026-01-07', type: 'Exam', label: 'Unit 2' }]),
      );

      expect(decidedTypes().get('2026-01-07')).toBe('Exam');
    });
  });

  describe('delegation to CalendarAdminService', () => {
    it('routes generateYear through CalendarAdminService.updateYear', async () => {
      await expect(service.generateYear(dto())).resolves.toEqual({
        message: 'Calendar generated for 2026',
        totalDays: 365,
      });

      expect(calendarAdminService.updateYear).toHaveBeenCalledWith(2026, {
        days: expect.arrayContaining([
          expect.objectContaining({ date: '2026-01-01' }),
        ]) as unknown,
      });
    });

    it('routes overrideDay through CalendarAdminService.updateDay', async () => {
      await expect(
        service.overrideDay('2026-01-07', 'Holiday', 'Founder Day'),
      ).resolves.toEqual({
        date: '2026-01-07',
        type: 'Holiday',
        label: 'Founder Day',
      });

      expect(calendarAdminService.updateDay).toHaveBeenCalledWith(
        '2026-01-07',
        { type: 'Holiday', label: 'Founder Day' },
      );
    });

    it('propagates attendance-guard ConflictException from overrideDay', async () => {
      calendarAdminService.updateDay.mockRejectedValue(
        new ConflictException('attendance already marked'),
      );

      await expect(
        service.overrideDay('2026-01-07', 'Holiday'),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('getRange cache keyspace', () => {
    it('rejects a range wider than the cap before touching Redis', async () => {
      await expect(
        service.getRange('2020-01-01', '2026-01-01'),
      ).rejects.toBeInstanceOf(BadRequestException);

      // A rejected range must not create a cache entry.
      expect(redis.get).not.toHaveBeenCalled();
      expect(prisma.academicCalendarDay.findMany).not.toHaveBeenCalled();
    });

    it('rejects from after to before touching Redis', async () => {
      await expect(
        service.getRange('2026-12-01', '2026-01-01'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(redis.get).not.toHaveBeenCalled();
      expect(prisma.academicCalendarDay.findMany).not.toHaveBeenCalled();
    });

    it('rejects an unparseable date rather than caching under it', async () => {
      await expect(
        service.getRange('not-a-date', 'also-not-a-date'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(redis.get).not.toHaveBeenCalled();
    });

    it('allows a full academic year', async () => {
      (prisma.academicCalendarDay.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.getRange('2026-06-01', '2027-05-31'),
      ).resolves.toBeDefined();

      expect(redis.get).toHaveBeenCalledWith(
        'calendar:range:v2:2026-06-01:2027-05-31',
      );
    });
  });
});
