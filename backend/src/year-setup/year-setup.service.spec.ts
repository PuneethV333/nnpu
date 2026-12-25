import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { DayType, Role, Stream } from '@/generated/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import {
  CalendarRedisService,
  SectionsRedisService,
} from '@/redis/redis.service';
import { LoggerService } from '@/logger/logger.service';
import {
  YearSetupService,
  defaultFixedHolidaysForYear,
} from './year-setup.service';

const utc = (date: string) => new Date(`${date}T00:00:00.000Z`);

describe('YearSetupService', () => {
  let service: YearSetupService;
  let tx: {
    academicYear: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
    };
    section: {
      findMany: jest.Mock;
      createMany: jest.Mock;
    };
    sectionSubject: {
      createMany: jest.Mock;
      findMany: jest.Mock;
    };
    sectionSubjectTeacher: {
      createMany: jest.Mock;
    };
    academicCalendarDay: {
      findMany: jest.Mock;
      createMany: jest.Mock;
    };
  };
  let prisma: {
    class: { findUnique: jest.Mock };
    $transaction: jest.Mock;
  };
  let redis: {
    del: jest.Mock;
    delPattern: jest.Mock;
  };
  let logger: {
    log: jest.Mock;
    warn: jest.Mock;
    error: jest.Mock;
    verbose: jest.Mock;
  };

  beforeEach(async () => {
    tx = {
      academicYear: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      section: {
        findMany: jest.fn(),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      sectionSubject: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      sectionSubjectTeacher: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      academicCalendarDay: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };

    prisma = {
      class: {
        findUnique: jest.fn().mockResolvedValue({ id: 'class-1', name: '1' }),
      },
      $transaction: jest
        .fn()
        .mockImplementation((fn: (client: typeof tx) => unknown) => fn(tx)),
    };

    redis = {
      del: jest.fn().mockResolvedValue(1),
      delPattern: jest.fn().mockResolvedValue(1),
    };

    logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      verbose: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        YearSetupService,
        { provide: PrismaService, useValue: prisma },
        { provide: CalendarRedisService, useValue: redis },
        { provide: SectionsRedisService, useValue: redis },
        { provide: LoggerService, useValue: logger },
      ],
    }).compile();

    service = module.get(YearSetupService);
  });

  it('creates academic year, 1st PUC sections, copies active staffing, and writes 365 calendar days', async () => {
    // 1st: findUnique by label (missing); 2nd: reference year; 3rd: overlap check (none);
    // 4th: previous year for staffing copy
    tx.academicYear.findUnique.mockResolvedValueOnce(null);
    tx.academicYear.findFirst
      .mockResolvedValueOnce({
        startDate: utc('2026-06-01'),
        endDate: utc('2027-03-31'),
      })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'ay-2026' });

    tx.academicYear.create.mockResolvedValue({
      id: 'ay-2027',
      label: '2027-28',
      startDate: utc('2027-06-01'),
      endDate: utc('2028-03-31'),
    });

    // 1st: existing sections in 2027; 2nd: created rows; 3rd: prior year sections; 4th: allSectionsForYear
    tx.section.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: 'sec-sci-a', name: '1-SCI-A', session: 'SCI-A' },
        { id: 'sec-com-a', name: '1-COM-A', session: 'COM-A' },
      ])
      .mockResolvedValueOnce([
        {
          session: 'SCI-A',
          subjects: [
            {
              subjectId: 'subj-phy',
              teachers: [
                {
                  teacher: {
                    id: 't-active',
                    role: Role.Teacher,
                    isActive: true,
                  },
                },
                {
                  teacher: {
                    id: 't-inactive',
                    role: Role.Teacher,
                    isActive: false,
                  },
                },
              ],
            },
          ],
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'sec-sci-a',
          name: '1-SCI-A',
          session: 'SCI-A',
          class: { name: '1' },
          _count: { subjects: 1, timetableSlots: 0 },
        },
        {
          id: 'sec-com-a',
          name: '1-COM-A',
          session: 'COM-A',
          class: { name: '1' },
          _count: { subjects: 0, timetableSlots: 0 },
        },
        {
          id: 'sec-2-sci-a',
          name: '2-SCI-A',
          session: 'SCI-A',
          class: { name: '2' },
          _count: { subjects: 5, timetableSlots: 10 },
        },
      ]);

    tx.sectionSubject.findMany.mockResolvedValueOnce([
      { id: 'ss-new-1', sectionId: 'sec-sci-a', subjectId: 'subj-phy' },
    ]);

    const result = await service.setupYear({
      year: 2027,
      scienceSections: 1,
      commerceSections: 1,
    });

    expect(result.academicYear).toEqual({
      id: 'ay-2027',
      label: '2027-28',
      startDate: '2027-06-01',
      endDate: '2028-03-31',
      created: true,
    });

    expect(tx.section.createMany).toHaveBeenCalledWith({
      data: [
        {
          name: '1-SCI-A',
          classId: 'class-1',
          session: 'SCI-A',
          academicYearId: 'ay-2027',
        },
        {
          name: '1-COM-A',
          classId: 'class-1',
          session: 'COM-A',
          academicYearId: 'ay-2027',
        },
      ],
      skipDuplicates: true,
    });

    expect(tx.sectionSubjectTeacher.createMany).toHaveBeenCalledWith({
      data: [{ sectionSubjectId: 'ss-new-1', teacherId: 't-active' }],
      skipDuplicates: true,
    });

    const calendarCalls = tx.academicCalendarDay.createMany.mock.calls as [
      {
        data: { date: Date; type: DayType; label: string | null }[];
        skipDuplicates: boolean;
      },
    ][];
    const calendarCall = calendarCalls[0][0];
    // 365 days in 2027 + 91 days in Jan-Mar 2028 (leap year) through endDate.
    expect(calendarCall.data).toHaveLength(456);
    expect(calendarCall.skipDuplicates).toBe(true);
    expect(
      calendarCall.data.some(
        (d) => d.date.toISOString().slice(0, 10) === '2028-03-31',
      ),
    ).toBe(true);

    // 2027-08-15 is a Sunday AND Independence Day — holiday takes precedence.
    const independenceDay = calendarCall.data.find(
      (d) => d.date.toISOString().slice(0, 10) === '2027-08-15',
    );
    expect(independenceDay).toEqual({
      date: utc('2027-08-15'),
      type: DayType.Holiday,
      label: 'Independence Day',
    });

    // 2027-01-03 is a Sunday (Weekend).
    const sunday = calendarCall.data.find(
      (d) => d.date.toISOString().slice(0, 10) === '2027-01-03',
    );
    expect(sunday).toEqual({
      date: utc('2027-01-03'),
      type: DayType.Weekend,
      label: null,
    });

    expect(result.calendar).toEqual({
      year: 2027,
      created: 456,
      existing: 0,
      daysInYear: 365,
      holidaysApplied: defaultFixedHolidaysForYear(2027),
    });

    expect(result.createdSections).toHaveLength(2);
    expect(result.createdSections[0]).toMatchObject({
      name: '1-SCI-A',
      stream: Stream.Science,
      copiedSubjects: 1,
      copiedTeachers: 1,
    });
    expect(result.existingSections).toHaveLength(1);
    expect(result.allSectionsForYear).toHaveLength(3);
    expect(redis.del).toHaveBeenCalledWith('sections:all');
    expect(redis.delPattern).toHaveBeenCalledWith('sections:teacher:*');
    expect(redis.delPattern).toHaveBeenCalledWith('calendar:range:v2:*');
  });

  it('skips creating existing sections and preserves existing calendar days', async () => {
    tx.academicYear.findUnique.mockResolvedValueOnce({
      id: 'ay-2027',
      label: '2027-28',
      startDate: utc('2027-06-01'),
      endDate: utc('2028-03-31'),
    });

    tx.section.findMany
      .mockResolvedValueOnce([
        { id: 'sec-sci-a', name: '1-SCI-A', session: 'SCI-A' },
      ])
      .mockResolvedValueOnce([
        {
          id: 'sec-sci-a',
          name: '1-SCI-A',
          session: 'SCI-A',
          class: { name: '1' },
          _count: { subjects: 4, timetableSlots: 8 },
        },
      ]);

    tx.academicCalendarDay.findMany.mockResolvedValueOnce([
      { date: utc('2027-01-01'), type: DayType.Working, label: null },
      { date: utc('2027-01-26'), type: DayType.Holiday, label: 'Republic Day' },
    ]);

    const result = await service.setupYear({
      year: 2027,
      scienceSections: 1,
      commerceSections: 0,
    });

    expect(result.academicYear.created).toBe(false);
    expect(tx.section.createMany).not.toHaveBeenCalled();
    expect(result.createdSections).toHaveLength(0);
    expect(result.calendar.created).toBe(454);
    expect(result.calendar.existing).toBe(2);
  });

  it('rejects duplicate or out-of-span custom holidays', async () => {
    tx.academicYear.findUnique.mockResolvedValue(null);
    tx.academicYear.findFirst.mockResolvedValue(null).mockResolvedValueOnce({
      startDate: utc('2026-06-01'),
      endDate: utc('2027-03-31'),
    });
    tx.academicYear.create.mockResolvedValue({
      id: 'ay-2027',
      label: '2027-28',
      startDate: utc('2027-06-01'),
      endDate: utc('2028-03-31'),
    });

    await expect(
      service.setupYear({
        year: 2027,
        scienceSections: 1,
        commerceSections: 1,
        holidays: [
          { date: '2027-01-26', label: 'Republic Day' },
          { date: '2027-01-26', label: 'Dup' },
        ],
      }),
    ).rejects.toThrow(/duplicate holiday date/);

    await expect(
      service.setupYear({
        year: 2027,
        scienceSections: 1,
        commerceSections: 1,
        holidays: [{ date: '2028-08-15', label: 'Outside span' }],
      }),
    ).rejects.toThrow(/outside the calendar span/);
  });

  it('throws when Class "1" is missing', async () => {
    prisma.class.findUnique.mockResolvedValueOnce(null);

    await expect(
      service.setupYear({
        year: 2027,
        scienceSections: 1,
        commerceSections: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
