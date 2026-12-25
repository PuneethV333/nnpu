import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, SecondLanguage, Stream, Week } from '@/generated/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import { TimetableRedisService } from '@/redis/redis.service';
import { TimetableAdminService } from './time-table-admin.service';
import type { SectionTimetableEditor } from './types/timetable-admin.types';

type CreateManyArg = {
  data: {
    sectionId: string;
    day: Week;
    periodId: string;
    subjectId: string;
    teacherId: string | null;
    combinationId: string | null;
    language: SecondLanguage | null;
  }[];
};

describe('TimetableAdminService', () => {
  let service: TimetableAdminService;
  let prisma: {
    period: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    section: { findUnique: jest.Mock };
    timetableSlot: {
      findMany: jest.Mock;
      count: jest.Mock;
    };
    sectionSubject: { findMany: jest.Mock };
    sectionSubjectTeacher: { findMany: jest.Mock };
    combination: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let tx: {
    timetableSlot: { deleteMany: jest.Mock; createMany: jest.Mock };
  };

  const createManyCalls = (): CreateManyArg[] =>
    (tx.timetableSlot.createMany.mock.calls as [CreateManyArg][]).map(
      (call) => call[0],
    );

  const time = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00.000Z`);

  const periodRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'p1',
    stream: Stream.Science,
    order: 1,
    startTime: time('08:00'),
    endTime: time('08:45'),
    isBreak: false,
    label: null,
    ...overrides,
  });

  const sectionRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'sec-1',
    name: '1-SCI-A',
    session: 'SCI-A',
    class: { name: '1' },
    ...overrides,
  });

  const editorResult: SectionTimetableEditor = {
    section: {
      id: 'sec-1',
      name: '1-SCI-A',
      session: 'SCI-A',
      className: '1',
      stream: Stream.Science,
    },
    periods: [],
    slots: [],
    subjects: [],
    combinations: [],
  };

  beforeEach(async () => {
    tx = {
      timetableSlot: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    prisma = {
      period: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      section: { findUnique: jest.fn().mockResolvedValue(null) },
      timetableSlot: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      sectionSubject: { findMany: jest.fn().mockResolvedValue([]) },
      sectionSubjectTeacher: { findMany: jest.fn().mockResolvedValue([]) },
      combination: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TimetableAdminService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: TimetableRedisService,
          useValue: { delPattern: jest.fn().mockResolvedValue(1) },
        },
      ],
    }).compile();

    service = module.get(TimetableAdminService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('periods', () => {
    it('lists periods ordered by stream then order, with an optional stream filter', async () => {
      prisma.period.findMany.mockResolvedValue([
        periodRow({ id: 'p1', stream: Stream.Science, order: 1 }),
        periodRow({ id: 'p11', stream: Stream.Commerce, order: 11 }),
      ]);

      const result = await service.getPeriods({ stream: Stream.Science });

      expect(prisma.period.findMany).toHaveBeenCalledWith({
        where: { stream: Stream.Science },
        orderBy: [{ stream: 'asc' }, { order: 'asc' }],
      });
      expect(result[0]).toEqual({
        id: 'p1',
        stream: Stream.Science,
        order: 1,
        startTime: '08:00',
        endTime: '08:45',
        isBreak: false,
        label: null,
      });
    });

    it('creates a period storing HH:MM as a UTC-anchored Date', async () => {
      prisma.period.findUnique.mockResolvedValue(null);
      prisma.period.findMany.mockResolvedValue([]);
      prisma.period.create.mockResolvedValue(periodRow({ label: 'Period 1' }));

      const result = await service.createPeriod({
        stream: Stream.Science,
        order: 1,
        startTime: '08:00',
        endTime: '08:45',
        isBreak: false,
        label: '  Period 1  ',
      });

      expect(prisma.period.create).toHaveBeenCalledWith({
        data: {
          stream: Stream.Science,
          order: 1,
          startTime: time('08:00'),
          endTime: time('08:45'),
          isBreak: false,
          label: 'Period 1',
        },
      });
      expect(result.startTime).toBe('08:00');
      expect(result.endTime).toBe('08:45');
    });

    it.each([
      ['8:00', '08:45'],
      ['08:00', '8:45'],
      ['24:00', '24:30'],
      ['08:60', '09:00'],
    ])('rejects malformed time %s-%s', async (startTime, endTime) => {
      await expect(
        service.createPeriod({
          stream: Stream.Science,
          order: 1,
          startTime,
          endTime,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.period.findUnique).not.toHaveBeenCalled();
    });

    it('rejects startTime not earlier than endTime', async () => {
      await expect(
        service.createPeriod({
          stream: Stream.Science,
          order: 1,
          startTime: '09:00',
          endTime: '08:45',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a duplicate order with the global-order message', async () => {
      prisma.period.findUnique.mockResolvedValue({
        id: 'other',
        stream: Stream.Science,
      });

      await expect(
        service.createPeriod({
          stream: Stream.Science,
          order: 1,
          startTime: '08:00',
          endTime: '08:45',
        }),
      ).rejects.toThrow(
        new ConflictException(
          'order 1 is already used; orders are unique across both streams (use 1-8 for Science and 11-18 for Commerce)',
        ),
      );
      expect(prisma.period.create).not.toHaveBeenCalled();
    });

    it('maps a P2002 unique violation to the order conflict', async () => {
      prisma.period.findUnique.mockResolvedValue(null);
      prisma.period.findMany.mockResolvedValue([]);
      prisma.period.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('unique', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.createPeriod({
          stream: Stream.Science,
          order: 1,
          startTime: '08:00',
          endTime: '08:45',
        }),
      ).rejects.toThrow(
        new ConflictException(
          'order 1 is already used; orders are unique across both streams (use 1-8 for Science and 11-18 for Commerce)',
        ),
      );
    });

    it('rejects an overlapping period in the same stream', async () => {
      prisma.period.findUnique.mockResolvedValue(null);
      prisma.period.findMany.mockResolvedValue([periodRow()]);

      await expect(
        service.createPeriod({
          stream: Stream.Science,
          order: 2,
          startTime: '08:30',
          endTime: '09:15',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.period.create).not.toHaveBeenCalled();
    });

    it('allows the same time range in a different stream', async () => {
      prisma.period.findUnique.mockResolvedValue(null);
      prisma.period.findMany.mockResolvedValue([]);
      prisma.period.create.mockResolvedValue(
        periodRow({
          id: 'p11',
          stream: Stream.Commerce,
          order: 11,
        }),
      );

      await service.createPeriod({
        stream: Stream.Commerce,
        order: 11,
        startTime: '08:00',
        endTime: '08:45',
      });

      expect(prisma.period.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { stream: Stream.Commerce } }),
      );
    });

    it('404s updating a missing period', async () => {
      prisma.period.findUnique.mockResolvedValue(null);

      await expect(
        service.updatePeriod('missing', { label: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('409s changing stream when timetable slots use the period', async () => {
      prisma.period.findUnique.mockResolvedValue(periodRow());
      prisma.timetableSlot.count.mockResolvedValue(2);

      await expect(
        service.updatePeriod('p1', { stream: Stream.Commerce }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.period.update).not.toHaveBeenCalled();
    });

    it('updates times and validates overlap against the same stream', async () => {
      prisma.period.findUnique.mockResolvedValueOnce(periodRow());
      prisma.period.findMany.mockResolvedValue([]);
      prisma.period.update.mockResolvedValue(
        periodRow({
          startTime: time('08:10'),
          endTime: time('08:50'),
        }),
      );

      const result = await service.updatePeriod('p1', {
        startTime: '08:10',
        endTime: '08:50',
      });

      expect(result.startTime).toBe('08:10');
      expect(prisma.period.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { stream: Stream.Science, id: { not: 'p1' } },
        }),
      );
    });

    it('409s updating order to one already used', async () => {
      prisma.period.findUnique
        .mockResolvedValueOnce(periodRow())
        .mockResolvedValueOnce({ id: 'other', stream: Stream.Science });

      await expect(
        service.updatePeriod('p1', { order: 2 }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.period.update).not.toHaveBeenCalled();
    });

    it('404s deleting a missing period', async () => {
      prisma.period.findUnique.mockResolvedValue(null);

      await expect(service.deletePeriod('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('409s deleting a period used by slots', async () => {
      prisma.period.findUnique.mockResolvedValue({ id: 'p1' });
      prisma.timetableSlot.count.mockResolvedValue(1);

      await expect(service.deletePeriod('p1')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.period.delete).not.toHaveBeenCalled();
    });

    it('returns {deleted:true,id} when deleting an unused period', async () => {
      prisma.period.findUnique.mockResolvedValue({ id: 'p1' });
      prisma.timetableSlot.count.mockResolvedValue(0);
      prisma.period.delete.mockResolvedValue(periodRow());

      await expect(service.deletePeriod('p1')).resolves.toEqual({
        deleted: true,
        id: 'p1',
      });
      expect(prisma.period.delete).toHaveBeenCalledWith({
        where: { id: 'p1' },
      });
    });

    it('maps a delete FK race (P2003) to 409', async () => {
      prisma.period.findUnique.mockResolvedValue({ id: 'p1' });
      prisma.timetableSlot.count.mockResolvedValue(0);
      prisma.period.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('fk', {
          code: 'P2003',
          clientVersion: 'test',
        }),
      );

      await expect(service.deletePeriod('p1')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('editor payload', () => {
    it('derives stream from Section.session and shapes periods/slots/subjects/combinations', async () => {
      prisma.section.findUnique.mockResolvedValue(sectionRow());
      prisma.period.findMany.mockResolvedValue([
        periodRow({ id: 'p1', order: 1 }),
      ]);
      prisma.timetableSlot.findMany.mockResolvedValue([
        {
          id: 'slot-1',
          day: Week.MONDAY,
          periodId: 'p1',
          subjectId: 'sub-1',
          subject: { name: 'Physics' },
          teacherId: 't1',
          teacher: { details: { name: 'Teacher One' } },
          combinationId: 'comb-1',
          combination: { code: 'S1' },
          language: SecondLanguage.Kannada,
        },
      ]);
      prisma.sectionSubject.findMany.mockResolvedValue([
        {
          subjectId: 'sub-1',
          subject: { name: 'Physics', hasPractical: true },
          teachers: [
            {
              teacher: {
                id: 't1',
                details: { name: 'Teacher One' },
              },
            },
          ],
        },
      ]);
      prisma.combination.findMany.mockResolvedValue([
        { id: 'comb-1', code: 'S1', name: 'PCM' },
      ]);

      const result = await service.getEditor('sec-1');

      expect(result).toEqual({
        section: {
          id: 'sec-1',
          name: '1-SCI-A',
          session: 'SCI-A',
          className: '1',
          stream: Stream.Science,
        },
        periods: [
          {
            id: 'p1',
            stream: Stream.Science,
            order: 1,
            startTime: '08:00',
            endTime: '08:45',
            isBreak: false,
            label: null,
          },
        ],
        slots: [
          {
            id: 'slot-1',
            day: Week.MONDAY,
            periodId: 'p1',
            subjectId: 'sub-1',
            subjectName: 'Physics',
            teacherId: 't1',
            teacherName: 'Teacher One',
            combinationId: 'comb-1',
            combinationCode: 'S1',
            language: SecondLanguage.Kannada,
          },
        ],
        subjects: [
          {
            subjectId: 'sub-1',
            name: 'Physics',
            hasPractical: true,
            teachers: [{ id: 't1', name: 'Teacher One' }],
          },
        ],
        combinations: [{ id: 'comb-1', code: 'S1', name: 'PCM' }],
      });
      expect(prisma.period.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { stream: Stream.Science } }),
      );
    });

    it('derives Commerce from a COM- session', async () => {
      prisma.section.findUnique.mockResolvedValue(
        sectionRow({
          id: 'sec-2',
          name: '1-COM-B',
          session: 'COM-B',
        }),
      );

      const result = await service.getEditor('sec-2');

      expect(result.section.stream).toBe(Stream.Commerce);
      expect(prisma.period.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { stream: Stream.Commerce } }),
      );
    });

    it('404s an unknown section', async () => {
      prisma.section.findUnique.mockResolvedValue(null);

      await expect(service.getEditor('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('rejects a section whose session has no stream prefix', async () => {
      prisma.section.findUnique.mockResolvedValue(sectionRow({ session: 'A' }));

      await expect(service.getEditor('sec-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('replaceSlots', () => {
    const setupReplaceMocks = () => {
      prisma.section.findUnique.mockResolvedValue(sectionRow());
      prisma.period.findMany.mockResolvedValue([
        periodRow({ id: 'p1', order: 1 }),
        periodRow({
          id: 'p2',
          order: 2,
          startTime: time('08:45'),
          endTime: time('09:30'),
        }),
        periodRow({
          id: 'pbreak',
          order: 3,
          startTime: time('09:30'),
          endTime: time('10:00'),
          isBreak: true,
        }),
      ]);
      prisma.sectionSubject.findMany.mockResolvedValue([
        {
          subjectId: 'sub-1',
          subject: { name: 'Physics', hasPractical: true },
          teachers: [
            {
              teacher: {
                id: 't1',
                role: Role.Teacher,
                isActive: true,
                details: { name: 'Teacher One' },
              },
            },
          ],
        },
        {
          subjectId: 'sub-2',
          subject: { name: 'Chemistry', hasPractical: true },
          teachers: [
            {
              teacher: {
                id: 't2',
                role: Role.Teacher,
                isActive: true,
                details: { name: 'Teacher Two' },
              },
            },
            {
              teacher: {
                id: 't3',
                role: Role.Teacher,
                isActive: true,
                details: { name: 'Teacher Three' },
              },
            },
          ],
        },
      ]);
      prisma.combination.findMany.mockResolvedValue([
        { id: 'comb-1', code: 'S1', name: 'PCM' },
      ]);
    };

    const slot = (overrides: Record<string, unknown> = {}) => ({
      day: Week.MONDAY,
      periodId: 'p1',
      subjectId: 'sub-1',
      teacherId: null as string | null,
      combinationId: null as string | null,
      language: null as SecondLanguage | null,
      ...overrides,
    });

    it('rejects more than 200 slots', async () => {
      prisma.section.findUnique.mockResolvedValue(sectionRow());

      await expect(
        service.replaceSlots('sec-1', {
          slots: Array.from({ length: 201 }, () => slot()),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it.each([
      ['invalid day', { day: 'SUNDAY' }, /slots\[0\].*day/i],
      ['unknown period', { periodId: 'nope' }, /slots\[0\].*period/i],
      ['break period', { periodId: 'pbreak' }, /slots\[0\].*break/i],
      ['unassigned subject', { subjectId: 'sub-x' }, /slots\[0\].*subject/i],
      [
        'teacher not assigned to this subject',
        { teacherId: 't2' },
        /slots\[0\].*teacher/i,
      ],
      [
        'combination not in stream',
        { combinationId: 'comb-com' },
        /slots\[0\].*combination/i,
      ],
    ])(
      'rejects %s naming the slot index',
      async (_label, overrides, message) => {
        setupReplaceMocks();

        await expect(
          service.replaceSlots('sec-1', {
            slots: [slot(overrides)],
          }),
        ).rejects.toThrow(message);

        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it('rejects a deactivated teacher', async () => {
      setupReplaceMocks();
      prisma.sectionSubject.findMany.mockResolvedValue([
        {
          subjectId: 'sub-1',
          subject: { name: 'Physics', hasPractical: true },
          teachers: [
            {
              teacher: {
                id: 't1',
                role: Role.Teacher,
                isActive: false,
                details: { name: 'Teacher One' },
              },
            },
          ],
        },
      ]);

      await expect(
        service.replaceSlots('sec-1', {
          slots: [slot({ teacherId: 't1' })],
        }),
      ).rejects.toThrow(/slots\[0\].*deactivated/i);
    });

    it('rejects a non-Teacher user as teacher', async () => {
      setupReplaceMocks();
      prisma.sectionSubject.findMany.mockResolvedValue([
        {
          subjectId: 'sub-1',
          subject: { name: 'Physics', hasPractical: true },
          teachers: [
            {
              teacher: {
                id: 't1',
                role: Role.Student,
                isActive: true,
                details: { name: 'Not A Teacher' },
              },
            },
          ],
        },
      ]);

      await expect(
        service.replaceSlots('sec-1', {
          slots: [slot({ teacherId: 't1' })],
        }),
      ).rejects.toThrow(/slots\[0\].*Teacher/i);
    });

    it('auto-fills a single assigned teacher and leaves multiple-teacher subjects null', async () => {
      setupReplaceMocks();
      const editorSpy = jest
        .spyOn(service, 'getEditor')
        .mockResolvedValue(editorResult);

      await service.replaceSlots('sec-1', {
        slots: [
          slot({ periodId: 'p1', subjectId: 'sub-1' }),
          slot({ periodId: 'p2', subjectId: 'sub-2' }),
        ],
      });

      expect(tx.timetableSlot.createMany).toHaveBeenCalledWith({
        data: [
          {
            sectionId: 'sec-1',
            day: Week.MONDAY,
            periodId: 'p1',
            subjectId: 'sub-1',
            teacherId: 't1',
            combinationId: null,
            language: null,
          },
          {
            sectionId: 'sec-1',
            day: Week.MONDAY,
            periodId: 'p2',
            subjectId: 'sub-2',
            teacherId: null,
            combinationId: null,
            language: null,
          },
        ],
      });
      expect(editorSpy).toHaveBeenCalledWith('sec-1');
    });

    it('does not auto-fill a single assigned teacher who is deactivated', async () => {
      setupReplaceMocks();
      prisma.sectionSubject.findMany.mockResolvedValue([
        {
          subjectId: 'sub-1',
          subject: { name: 'Physics', hasPractical: true },
          teachers: [
            {
              teacher: {
                id: 't1',
                role: Role.Teacher,
                isActive: false,
                details: { name: 'Teacher One' },
              },
            },
          ],
        },
      ]);
      jest.spyOn(service, 'getEditor').mockResolvedValue(editorResult);

      await service.replaceSlots('sec-1', {
        slots: [slot()],
      });

      expect(tx.timetableSlot.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            teacherId: null,
          }),
        ],
      });
    });

    it('rejects two overlapping common slots in the same cell', async () => {
      setupReplaceMocks();

      await expect(
        service.replaceSlots('sec-1', {
          slots: [
            slot({ subjectId: 'sub-1', teacherId: 't1' }),
            slot({ subjectId: 'sub-2', teacherId: null }),
          ],
        }),
      ).rejects.toThrow(/slots\[0\] and slots\[1\].*same cell/i);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('allows two slots in the same cell when their languages differ', async () => {
      setupReplaceMocks();
      jest.spyOn(service, 'getEditor').mockResolvedValue(editorResult);

      await service.replaceSlots('sec-1', {
        slots: [
          slot({
            subjectId: 'sub-1',
            teacherId: 't1',
            language: SecondLanguage.Kannada,
          }),
          slot({
            subjectId: 'sub-2',
            teacherId: null,
            language: SecondLanguage.Hindi,
          }),
        ],
      });

      expect(tx.timetableSlot.createMany).toHaveBeenCalledTimes(1);
      expect(createManyCalls()[0].data).toHaveLength(2);
    });

    it('rejects a teacher double-booked within the payload', async () => {
      setupReplaceMocks();

      await expect(
        service.replaceSlots('sec-1', {
          slots: [
            slot({
              subjectId: 'sub-1',
              teacherId: 't1',
              language: SecondLanguage.Kannada,
            }),
            slot({
              subjectId: 'sub-1',
              teacherId: 't1',
              language: SecondLanguage.Hindi,
            }),
          ],
        }),
      ).rejects.toThrow(/slots\[0\] and slots\[1\].*double-booked/i);
    });

    it('409s on a cross-section teacher clash and names the other section/period', async () => {
      setupReplaceMocks();
      prisma.timetableSlot.findMany.mockResolvedValue([
        {
          teacherId: 't1',
          day: Week.MONDAY,
          section: { name: '1-SCI-B' },
          period: {
            order: 1,
            startTime: time('08:00'),
            endTime: time('08:45'),
          },
        },
      ]);

      await expect(
        service.replaceSlots('sec-1', {
          slots: [slot({ teacherId: 't1' })],
        }),
      ).rejects.toThrow(/slots\[0\].*1-SCI-B.*period 1/i);

      expect(prisma.timetableSlot.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            sectionId: { not: 'sec-1' },
            day: { in: [Week.MONDAY] },
          },
        }),
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('atomically deletes the old grid and inserts the new one in a 30s transaction', async () => {
      setupReplaceMocks();
      jest.spyOn(service, 'getEditor').mockResolvedValue(editorResult);

      const result = await service.replaceSlots('sec-1', {
        slots: [slot({ teacherId: 't1' })],
      });

      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        timeout: 30_000,
      });
      expect(tx.timetableSlot.deleteMany).toHaveBeenCalledWith({
        where: { sectionId: 'sec-1' },
      });
      expect(tx.timetableSlot.createMany).toHaveBeenCalledTimes(1);
      expect(createManyCalls()[0].data[0]).not.toHaveProperty('timetableId');
      expect(result).toBe(editorResult);
    });

    it('clears the grid without createMany when slots is empty', async () => {
      setupReplaceMocks();
      jest.spyOn(service, 'getEditor').mockResolvedValue(editorResult);

      await service.replaceSlots('sec-1', { slots: [] });

      expect(tx.timetableSlot.deleteMany).toHaveBeenCalledWith({
        where: { sectionId: 'sec-1' },
      });
      expect(tx.timetableSlot.createMany).not.toHaveBeenCalled();
    });
  });
});
