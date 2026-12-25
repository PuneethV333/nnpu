import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@/generated/prisma';
import { SectionsService } from './sections.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  ProfileRedisService,
  SectionsRedisService,
  TimetableRedisService,
} from '@/redis/redis.service';
import { LoggerService } from '@/logger/logger.service';
import type { AssignSubjectsDto, SetClassTeacherDto } from './dto';

describe('SectionsService assignments', () => {
  let service: SectionsService;
  let prisma: {
    section: {
      findUnique: jest.Mock;
      update: jest.Mock;
      findMany: jest.Mock;
    };
    academicYear: { findFirst: jest.Mock };
    subject: { findMany: jest.Mock };
    user: { findMany: jest.Mock };
    sectionSubject: { findMany: jest.Mock; upsert: jest.Mock };
    sectionSubjectTeacher: { deleteMany: jest.Mock; createMany: jest.Mock };
    timetableSlot: { updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let redis: { delPattern: jest.Mock; del: jest.Mock };

  beforeEach(async () => {
    prisma = {
      section: {
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      academicYear: { findFirst: jest.fn() },
      subject: { findMany: jest.fn() },
      user: { findMany: jest.fn() },
      sectionSubject: { findMany: jest.fn(), upsert: jest.fn() },
      sectionSubjectTeacher: { deleteMany: jest.fn(), createMany: jest.fn() },
      timetableSlot: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      $transaction: jest.fn(),
    };
    // `assignSubjects` now uses the interactive form because it needs the
    // upserted row's id to address its teacher rows. Hand the callback the same
    // mock client as the "tx".
    prisma.$transaction.mockImplementation(
      (cb: (t: typeof prisma) => unknown) => cb(prisma),
    );
    redis = {
      delPattern: jest.fn().mockResolvedValue(1),
      del: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SectionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: SectionsRedisService, useValue: redis },
        { provide: ProfileRedisService, useValue: redis },
        { provide: TimetableRedisService, useValue: redis },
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

    service = module.get(SectionsService);
  });

  const teacher = (id: string, role = 'Teacher', isActive = true) => ({
    id,
    role,
    isActive,
  });

  describe('setClassTeacher', () => {
    it('assigns a teacher and invalidates both my-sections caches', async () => {
      prisma.section.findUnique
        // section-exists probe, then the previous-holder probe
        .mockResolvedValueOnce({ id: 'section-1' })
        .mockResolvedValueOnce({ classTeacherId: 'teacher-old' });
      prisma.user.findMany.mockResolvedValue([teacher('teacher-1')]);
      prisma.section.update.mockResolvedValue({
        id: 'section-1',
        classTeacherId: 'teacher-1',
      });

      const dto = { teacherId: 'teacher-1' } as SetClassTeacherDto;
      await expect(service.setClassTeacher('section-1', dto)).resolves.toEqual({
        id: 'section-1',
        classTeacherId: 'teacher-1',
      });

      // `sections:all` carries `isClassTeacher`, derived from the very field
      // this call writes, so it has to go too — otherwise the admin's section
      // list still says the save did not work for the TTL.
      expect(redis.delPattern).toHaveBeenCalledWith('sections:teacher:*');
      expect(redis.del).toHaveBeenCalledWith('sections:all');
      // `/auth/me` embeds `classTeacherOf` (and students' section.classTeacher),
      // so section caches alone left profiles stale for five minutes.
      expect(redis.delPattern).toHaveBeenCalledWith('me:*');

      expect(prisma.section.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'section-1' },
          data: { classTeacherId: 'teacher-1' },
        }),
      );

      // getMySections caches per user for 300s. Without this the new teacher
      // cannot see their section and the old one still can.
      expect(redis.delPattern).toHaveBeenCalledWith('sections:teacher:*');
    });

    it('404s for an unknown section', async () => {
      prisma.section.findUnique.mockResolvedValue(null);

      await expect(
        service.setClassTeacher('nope', { teacherId: null }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(prisma.section.update).not.toHaveBeenCalled();
    });

    it('rejects a non-Teacher id', async () => {
      prisma.section.findUnique.mockResolvedValue({ id: 'section-1' });
      // A Student/Admin id would create an assignment no attendance path honours.
      prisma.user.findMany.mockResolvedValue([teacher('student-9', 'Student')]);

      await expect(
        service.setClassTeacher('section-1', {
          teacherId: 'student-9',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.section.update).not.toHaveBeenCalled();
    });

    it('rejects a deactivated teacher', async () => {
      prisma.section.findUnique.mockResolvedValue({ id: 'section-1' });
      prisma.user.findMany.mockResolvedValue([
        teacher('teacher-1', 'Teacher', false),
      ]);

      await expect(
        service.setClassTeacher('section-1', {
          teacherId: 'teacher-1',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('409s when the teacher already class-teachers another section', async () => {
      prisma.section.findUnique
        .mockResolvedValueOnce({ id: 'section-1' })
        .mockResolvedValueOnce({ classTeacherId: null });
      prisma.user.findMany.mockResolvedValue([teacher('teacher-1')]);
      prisma.section.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('unique', {
          code: 'P2002',
          clientVersion: '7.9.0',
        }),
      );

      // Section.classTeacherId is @unique: one teacher, one section.
      await expect(
        service.setClassTeacher('section-1', {
          teacherId: 'teacher-1',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('allows clearing the class teacher with null', async () => {
      prisma.section.findUnique
        .mockResolvedValueOnce({ id: 'section-1' })
        .mockResolvedValueOnce({ classTeacherId: 'teacher-1' });
      prisma.section.update.mockResolvedValue({
        id: 'section-1',
        classTeacherId: null,
      });

      await expect(
        service.setClassTeacher('section-1', { teacherId: null }),
      ).resolves.toEqual({ id: 'section-1', classTeacherId: null });

      // No teacher validation needed for a clear.
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });
  });

  describe('assignSubjects', () => {
    const dto: AssignSubjectsDto = {
      assignments: [
        { subjectId: 'sub-1', teacherIds: ['teacher-1'] },
        { subjectId: 'sub-2', teacherIds: ['teacher-2'] },
      ],
    };

    beforeEach(() => {
      prisma.section.findUnique.mockResolvedValue({ id: 'section-1' });
      prisma.subject.findMany.mockResolvedValue([
        { id: 'sub-1' },
        { id: 'sub-2' },
      ]);
      prisma.user.findMany.mockResolvedValue([
        teacher('teacher-1'),
        teacher('teacher-2'),
      ]);
      prisma.sectionSubject.findMany.mockResolvedValue([]);
      // The service reads `row.id` off the upsert to address its teacher rows.
      prisma.sectionSubject.upsert.mockResolvedValue({ id: 'ss-1' });
      prisma.sectionSubjectTeacher.createMany.mockResolvedValue({ count: 1 });
      prisma.sectionSubjectTeacher.deleteMany.mockResolvedValue({ count: 0 });
      prisma.section.findUnique.mockResolvedValue({
        id: 'section-1',
        name: 'A',
        session: 'SCI-A',
        classTeacher: null,
        subjects: [],
      });
    });

    it('keeps one row per subject and writes its teachers as a set', async () => {
      await service.assignSubjects('section-1', dto);

      expect(prisma.sectionSubject.upsert).toHaveBeenCalledTimes(2);
      // The row no longer carries a teacher; the set lives beside it.
      expect(prisma.sectionSubject.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            sectionId_subjectId: { sectionId: 'section-1', subjectId: 'sub-1' },
          },
          update: {},
          create: { sectionId: 'section-1', subjectId: 'sub-1' },
        }),
      );
      expect(prisma.sectionSubjectTeacher.createMany).toHaveBeenCalledWith({
        data: [{ sectionSubjectId: 'ss-1', teacherId: 'teacher-1' }],
      });
    });

    it('assigns more than one teacher to a subject', async () => {
      await service.assignSubjects('section-1', {
        assignments: [
          { subjectId: 'sub-1', teacherIds: ['teacher-1', 'teacher-2'] },
        ],
      });

      expect(prisma.sectionSubjectTeacher.createMany).toHaveBeenCalledWith({
        data: [
          { sectionSubjectId: 'ss-1', teacherId: 'teacher-1' },
          { sectionSubjectId: 'ss-1', teacherId: 'teacher-2' },
        ],
      });
    });

    it('dedupes a teacher listed twice for one subject', async () => {
      // [sectionSubjectId, teacherId] is unique, so a duplicate would abort the
      // transaction on P2002.
      await service.assignSubjects('section-1', {
        assignments: [
          { subjectId: 'sub-1', teacherIds: ['teacher-1', 'teacher-1'] },
        ],
      });

      expect(prisma.sectionSubjectTeacher.createMany).toHaveBeenCalledWith({
        data: [{ sectionSubjectId: 'ss-1', teacherId: 'teacher-1' }],
      });
    });

    it('rejects a duplicate subject in the same request', async () => {
      // Two rows for one subject would race on the [sectionId, subjectId] unique.
      await expect(
        service.assignSubjects('section-1', {
          assignments: [
            { subjectId: 'sub-1', teacherIds: ['teacher-1'] },
            { subjectId: 'sub-1', teacherIds: ['teacher-2'] },
          ],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.sectionSubject.upsert).not.toHaveBeenCalled();
    });

    it('rejects an unknown subject before writing', async () => {
      prisma.subject.findMany.mockResolvedValue([{ id: 'sub-1' }]);

      await expect(
        service.assignSubjects('section-1', dto),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.sectionSubject.upsert).not.toHaveBeenCalled();
    });

    it('rejects a non-Teacher assignment', async () => {
      prisma.user.findMany.mockResolvedValue([teacher('admin-1', 'Admin')]);

      await expect(
        service.assignSubjects('section-1', {
          assignments: [{ subjectId: 'sub-1', teacherIds: ['admin-1'] }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('invalidates the previous holder when a subject is reassigned', async () => {
      prisma.sectionSubject.findMany.mockResolvedValue([
        { subjectId: 'sub-1', teachers: [{ teacherId: 'teacher-old' }] },
      ]);

      await service.assignSubjects('section-1', dto);

      // teacher-old no longer holds sub-1 and must not keep seeing the section.
      expect(redis.delPattern).toHaveBeenCalledWith('sections:teacher:*');
      expect(redis.del).toHaveBeenCalledWith('sections:all');
      // The cached profile's teachingSubjects list changes on reassignment too.
      expect(redis.delPattern).toHaveBeenCalledWith('me:*');
      expect(prisma.timetableSlot.updateMany).toHaveBeenCalledWith({
        where: {
          sectionId: 'section-1',
          subjectId: 'sub-1',
          teacherId: { notIn: ['teacher-1'] },
        },
        data: { teacherId: null },
      });
    });

    it('keeps the subject and clears its teachers when teacherIds is empty', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      await service.assignSubjects('section-1', {
        assignments: [{ subjectId: 'sub-1', teacherIds: [] }],
      });

      expect(prisma.sectionSubject.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ update: {} }),
      );
      // Unstaffed means the row survives with no teacher rows.
      expect(prisma.sectionSubjectTeacher.deleteMany).toHaveBeenCalledWith({
        where: { sectionSubjectId: 'ss-1' },
      });
      expect(prisma.sectionSubjectTeacher.createMany).not.toHaveBeenCalled();
      expect(prisma.timetableSlot.updateMany).toHaveBeenCalledWith({
        where: {
          sectionId: 'section-1',
          subjectId: 'sub-1',
          teacherId: { not: null },
        },
        data: { teacherId: null },
      });
    });

    it('does not fail the write when cache invalidation throws', async () => {
      redis.delPattern.mockRejectedValue(new Error('redis down'));

      await expect(
        service.assignSubjects('section-1', dto),
      ).resolves.toBeDefined();
    });
  });
});

describe('SectionsService academic-year filtering', () => {
  const identity = {
    authId: 'auth-1',
    role: 'Teacher' as const,
    jti: 'jti-1',
    tokenVersion: 0,
    userId: 'teacher-1',
    isActive: true,
    sectionId: null,
    combinationId: null,
    language: null,
    schoolId: 'school-1',
    classTeacherSectionId: null,
  };

  const sectionRow = (id: string, academicYearId: string, label: string) => ({
    id,
    name: id,
    session: `SCI-${id}`,
    classId: `class-${id}`,
    academicYearId,
    classTeacherId: null,
    class: { name: '1 PUC' },
    academicYear: { label, startDate: new Date('2026-06-01') },
    _count: { students: 10 },
  });

  let service: SectionsService;
  let prisma: {
    section: { findMany: jest.Mock };
    academicYear: { findFirst: jest.Mock };
  };
  let redis: {
    get: jest.Mock;
    set: jest.Mock;
    del: jest.Mock;
    delPattern: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      section: { findMany: jest.fn() },
      academicYear: { findFirst: jest.fn().mockResolvedValue({ id: 'ay-26' }) },
    };
    redis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(1),
      delPattern: jest.fn().mockResolvedValue(1),
    };
    service = new SectionsService(
      prisma as unknown as PrismaService,
      redis as unknown as SectionsRedisService,
      redis as unknown as ProfileRedisService,
      redis as unknown as TimetableRedisService,
      {
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      } as unknown as LoggerService,
    );
  });

  it('defaults /sections/mine to the current academic year', async () => {
    prisma.section.findMany.mockResolvedValue([
      sectionRow('sec-26', 'ay-26', '2026-27'),
    ]);

    const result = await service.getMySections(identity);

    const call = prisma.section.findMany.mock.calls[0] as unknown as
      [{ where?: Record<string, unknown> }] | undefined;
    const where = call?.[0]?.where;
    expect(where).toMatchObject({ academicYearId: 'ay-26' });
    expect(result).toHaveLength(1);
    expect(result[0].academicYearId).toBe('ay-26');
  });

  it('allows an explicit all-years teacher list', async () => {
    prisma.section.findMany.mockResolvedValue([
      sectionRow('sec-25', 'ay-25', '2025-26'),
      sectionRow('sec-26', 'ay-26', '2026-27'),
    ]);

    const result = await service.getMySections(identity, {
      academicYear: 'all',
    });

    const call = prisma.section.findMany.mock.calls[0] as unknown as
      [{ where?: Record<string, unknown> }] | undefined;
    const where = call?.[0]?.where;
    expect(where).not.toHaveProperty('academicYearId');
    expect(result).toHaveLength(2);
  });

  it('filters /sections to the current year only when requested', async () => {
    prisma.section.findMany.mockResolvedValue([
      sectionRow('sec-25', 'ay-25', '2025-26'),
      sectionRow('sec-26', 'ay-26', '2026-27'),
    ]);

    const result = await service.getAllSections(identity, {
      academicYear: 'current',
    });

    expect(result.map((s) => s.id)).toEqual(['sec-26']);
  });

  it('returns all sections when no filter is requested', async () => {
    prisma.section.findMany.mockResolvedValue([
      sectionRow('sec-25', 'ay-25', '2025-26'),
      sectionRow('sec-26', 'ay-26', '2026-27'),
    ]);

    const result = await service.getAllSections(identity);

    expect(result).toHaveLength(2);
  });

  it('filters cached all-sections too', async () => {
    redis.get.mockResolvedValue([
      {
        id: 'sec-25',
        name: 'sec-25',
        session: 'SCI-A',
        className: '1 PUC',
        academicYearLabel: '2025-26',
        academicYearStart: 2025,
        academicYearId: 'ay-25',
        isClassTeacher: false,
        studentCount: 0,
      },
      {
        id: 'sec-26',
        name: 'sec-26',
        session: 'SCI-A',
        className: '1 PUC',
        academicYearLabel: '2026-27',
        academicYearStart: 2026,
        academicYearId: 'ay-26',
        isClassTeacher: false,
        studentCount: 0,
      },
    ]);

    const result = await service.getAllSections(identity, {
      academicYear: 'current',
    });

    expect(prisma.section.findMany).not.toHaveBeenCalled();
    expect(result.map((s) => s.id)).toEqual(['sec-26']);
  });
});
