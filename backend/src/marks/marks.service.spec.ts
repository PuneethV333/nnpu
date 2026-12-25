/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { MarksService } from './marks.service';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';
import { AttendanceRedisService } from '@/redis/redis.service';
import { STUDENT_PERFORMANCE_CACHE_PREFIX } from '@/common/utils/cache-keys';

const ASSESSMENT = {
  id: 'assessment-1',
  sectionId: 'section-1',
  subjectId: 'subject-1',
  name: 'Unit Test 1',
  category: 'UnitTest',
  maxMarks: 25,
};

describe('MarksService', () => {
  let service: MarksService;
  let prisma: jest.Mocked<PrismaService>;
  const redis = { delPattern: jest.fn().mockResolvedValue(0) };

  const buildModule = async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MarksService,
        {
          provide: PrismaService,
          useValue: {
            auth: { findUnique: jest.fn() },
            user: { findMany: jest.fn(), findUnique: jest.fn() },
            section: { findUnique: jest.fn() },
            assessment: {
              findUnique: jest.fn(),
              findMany: jest.fn(),
              create: jest.fn(),
            },
            sectionSubject: {
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              findMany: jest.fn(),
            },
            sectionSubjectTeacher: { findFirst: jest.fn() },
            subject: { findUnique: jest.fn() },
            mark: { findMany: jest.fn(), upsert: jest.fn() },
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
          provide: NotificationService,
          useValue: { notifyUsers: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: AttendanceRedisService,
          useValue: redis,
        },
      ],
    }).compile();

    service = module.get(MarksService);
    prisma = module.get(PrismaService);
  };

  beforeEach(async () => {
    await buildModule();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const asAdmin = () =>
    (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
      userId: 'admin-1',
      user: { role: 'Admin' },
    });

  const withAssessment = () =>
    (prisma.assessment.findUnique as jest.Mock).mockResolvedValue(ASSESSMENT);

  const sectionStudents = (ids: string[]) =>
    (prisma.user.findMany as jest.Mock).mockResolvedValue(
      ids.map((id) => ({ id })),
    );

  describe('enterMarks authorization', () => {
    it('throws Unauthorized when the auth record does not exist', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.enterMarks(
          {
            assessmentId: 'assessment-1',
            entries: [{ studentId: 's1', marksObtained: 10 }],
          },
          'ghost',
        ),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects a teacher who is not the assigned teacher for the subject', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      withAssessment();
      (prisma.sectionSubject.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.enterMarks(
          {
            assessmentId: 'assessment-1',
            entries: [{ studentId: 's1', marksObtained: 10 }],
          },
          'auth-1',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.mark.upsert).not.toHaveBeenCalled();
    });

    it('rejects marks above the assessment max', async () => {
      asAdmin();
      withAssessment();
      sectionStudents(['s1']);

      await expect(
        service.enterMarks(
          {
            assessmentId: 'assessment-1',
            entries: [{ studentId: 's1', marksObtained: 26 }],
          },
          'auth-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a student who does not belong to the assessment section', async () => {
      asAdmin();
      withAssessment();
      // 'outsider' is in a different section, so it isn't in this set.
      sectionStudents(['s1', 's2']);

      await expect(
        service.enterMarks(
          {
            assessmentId: 'assessment-1',
            entries: [
              { studentId: 's1', marksObtained: 10 },
              { studentId: 'outsider', marksObtained: 12 },
            ],
          },
          'auth-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // The cross-section write must never reach the upsert.
      expect(prisma.mark.upsert).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects the same student appearing twice', async () => {
      asAdmin();
      withAssessment();
      sectionStudents(['s1']);

      await expect(
        service.enterMarks(
          {
            assessmentId: 'assessment-1',
            entries: [
              { studentId: 's1', marksObtained: 10 },
              { studentId: 's1', marksObtained: 20 },
            ],
          },
          'auth-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      // A duplicate would otherwise be silently overwritten by the later entry.
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('allows a partial submission of the section students', async () => {
      asAdmin();
      withAssessment();
      sectionStudents(['s1', 's2', 's3']);

      await service.enterMarks(
        {
          assessmentId: 'assessment-1',
          entries: [{ studentId: 's1', marksObtained: 10 }],
        },
        'auth-1',
      );

      // Unlike attendance, marks need not cover the whole section.
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(redis.delPattern).toHaveBeenCalledWith(
        STUDENT_PERFORMANCE_CACHE_PREFIX,
      );
    });
  });
  describe('listAssessments authorization', () => {
    const asTeacher = () =>
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });

    it('rejects a teacher with no assignment in that section', async () => {
      // Regression: sectionId/subjectId arrived unvalidated and authorization was
      // skipped entirely, so any logged-in user could list every assessment in
      // the school.
      asTeacher();
      (prisma.sectionSubjectTeacher.findFirst as jest.Mock).mockResolvedValue(
        null,
      );

      await expect(
        service.listAssessments('section-1', undefined, 'teacher-auth'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.assessment.findMany).not.toHaveBeenCalled();
    });

    it('allows a teacher assigned to the section', async () => {
      asTeacher();
      (prisma.sectionSubjectTeacher.findFirst as jest.Mock).mockResolvedValue({
        id: 'ss-1',
      });
      (prisma.assessment.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.listAssessments('section-1', undefined, 'teacher-auth'),
      ).resolves.toEqual([]);

      expect(prisma.assessment.findMany).toHaveBeenCalledWith({
        where: { sectionId: 'section-1' },
        orderBy: { createdAt: 'asc' },
      });
    });

    it('uses the stricter subject check when subjectId is supplied', async () => {
      asTeacher();
      (prisma.sectionSubjectTeacher.findFirst as jest.Mock).mockResolvedValue(
        null,
      );
      (prisma.assessment.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.listAssessments('section-1', 'subject-1', 'teacher-auth'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('lets an Admin list without any assignment lookup', async () => {
      asAdmin();
      (prisma.assessment.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.listAssessments('section-1', undefined, 'admin-auth'),
      ).resolves.toEqual([]);
    });
  });

  describe('getFinalReport authorization', () => {
    it('rejects a teacher who does not teach that student', async () => {
      // Regression: role === 'Teacher' alone granted access to ANY student's
      // report for ANY subject.
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        sectionId: 'section-9',
      });
      (prisma.sectionSubjectTeacher.findFirst as jest.Mock).mockResolvedValue(
        null,
      );

      await expect(
        service.getFinalReport('student-9', 'subject-1', 'teacher-auth'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.mark.findMany).not.toHaveBeenCalled();
    });

    it("allows a teacher assigned to the student's own section", async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        sectionId: 'section-1',
      });
      (prisma.sectionSubjectTeacher.findFirst as jest.Mock).mockResolvedValue({
        id: 'ss-1',
      });
      (prisma.mark.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.getFinalReport('student-1', 'subject-1', 'teacher-auth'),
      ).resolves.toBeDefined();
    });

    it('throws NotFound for an unknown student', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.getFinalReport('ghost', 'subject-1', 'teacher-auth'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getAssessmentLeaderboard', () => {
    const leaderboardAssessment = {
      ...ASSESSMENT,
      subject: { name: 'Physics' },
      section: {
        id: 'section-1',
        name: '1-SCI-A',
        classId: 'class-1',
        academicYearId: 'year-1',
        class: { name: '1 PUC' },
      },
    };

    const withLeaderboardAssessment = () =>
      (prisma.assessment.findUnique as jest.Mock).mockResolvedValue(
        leaderboardAssessment,
      );

    const asStudent = (sectionId: string) =>
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: `student-${sectionId}`,
        user: { role: 'Student', sectionId },
      });

    const asTeacher = () =>
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });

    it('throws Unauthorized when the auth record does not exist', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.getAssessmentLeaderboard('assessment-1', 'ghost'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('throws NotFound for an unknown assessment', async () => {
      asAdmin();
      (prisma.assessment.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.getAssessmentLeaderboard('ghost', 'admin-auth'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects a teacher not assigned to the subject without reading marks', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      withLeaderboardAssessment();
      (prisma.sectionSubjectTeacher.findFirst as jest.Mock).mockResolvedValue(
        null,
      );

      await expect(
        service.getAssessmentLeaderboard('assessment-1', 'teacher-auth'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.mark.findMany).not.toHaveBeenCalled();
    });

    it('ranks entries by score, with tied marks sharing a rank', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      withLeaderboardAssessment();
      (prisma.sectionSubjectTeacher.findFirst as jest.Mock).mockResolvedValue({
        id: 'ss-1',
      });
      (prisma.mark.findMany as jest.Mock).mockResolvedValue([
        {
          studentId: 's1',
          marksObtained: 20,
          createdAt: new Date('2026-01-01'),
          student: { id: 's1', details: { name: 'Asha' } },
        },
        {
          studentId: 's2',
          marksObtained: 20,
          createdAt: new Date('2026-01-02'),
          student: { id: 's2', details: { name: 'Arjun' } },
        },
        {
          studentId: 's3',
          marksObtained: 15,
          createdAt: new Date('2026-01-03'),
          student: { id: 's3', details: { name: 'Meera' } },
        },
      ]);

      await expect(
        service.getAssessmentLeaderboard('assessment-1', 'teacher-auth'),
      ).resolves.toEqual({
        assessmentId: 'assessment-1',
        assessmentName: 'Unit Test 1',
        subjectName: 'Physics',
        maxMarks: 25,
        scope: 'section',
        className: '1 PUC',
        sectionId: 'section-1',
        sectionName: '1-SCI-A',
        entries: [
          {
            rank: 1,
            studentId: 's1',
            name: 'Asha',
            marksObtained: 20,
            maxMarks: 25,
            percentage: 80,
            sectionId: 'section-1',
            sectionName: '1-SCI-A',
          },
          {
            rank: 1,
            studentId: 's2',
            name: 'Arjun',
            marksObtained: 20,
            maxMarks: 25,
            percentage: 80,
            sectionId: 'section-1',
            sectionName: '1-SCI-A',
          },
          {
            rank: 3,
            studentId: 's3',
            name: 'Meera',
            marksObtained: 15,
            maxMarks: 25,
            percentage: 60,
            sectionId: 'section-1',
            sectionName: '1-SCI-A',
          },
        ],
      });

      expect(prisma.assessment.findMany).not.toHaveBeenCalled();
      expect(prisma.mark.findMany).toHaveBeenCalledWith({
        where: { assessmentId: { in: ['assessment-1'] } },
        relationLoadStrategy: 'join',
        include: {
          student: {
            select: { id: true, details: { select: { name: true } } },
          },
        },
        orderBy: [{ marksObtained: 'desc' }, { createdAt: 'asc' }],
      });
    });

    it('lets an Admin view without an assignment lookup', async () => {
      asAdmin();
      withLeaderboardAssessment();
      (prisma.mark.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.getAssessmentLeaderboard('assessment-1', 'admin-auth'),
      ).resolves.toMatchObject({ entries: [] });

      expect(prisma.sectionSubjectTeacher.findFirst).not.toHaveBeenCalled();
    });

    it('lets a student in the assessment section view the leaderboard', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'student-1',
        user: { role: 'Student', sectionId: 'section-1' },
      });
      withLeaderboardAssessment();
      (prisma.mark.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.getAssessmentLeaderboard('assessment-1', 'student-auth'),
      ).resolves.toMatchObject({ assessmentId: 'assessment-1', entries: [] });
    });

    it('rejects a student from another section without reading marks', async () => {
      asStudent('section-2');
      withLeaderboardAssessment();

      await expect(
        service.getAssessmentLeaderboard('assessment-1', 'student-auth'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.mark.findMany).not.toHaveBeenCalled();
    });

    it('combines matching exams across sections of the same class in class scope', async () => {
      asAdmin();
      withLeaderboardAssessment();
      (prisma.assessment.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'assessment-2',
          sectionId: 'section-2',
          section: { name: '1-SCI-B' },
        },
        // Same section as the base assessment; the base row must win so the
        // student list cannot double-count one section.
        {
          id: 'assessment-duplicate',
          sectionId: 'section-1',
          section: { name: '1-SCI-A' },
        },
      ]);
      (prisma.mark.findMany as jest.Mock).mockResolvedValue([
        {
          studentId: 's4',
          assessmentId: 'assessment-2',
          marksObtained: 22,
          createdAt: new Date('2026-01-01'),
          student: { id: 's4', details: { name: 'Rohan' } },
        },
        {
          studentId: 's1',
          assessmentId: 'assessment-1',
          marksObtained: 20,
          createdAt: new Date('2026-01-02'),
          student: { id: 's1', details: { name: 'Asha' } },
        },
        {
          studentId: 's5',
          assessmentId: 'assessment-2',
          marksObtained: 20,
          createdAt: new Date('2026-01-03'),
          student: { id: 's5', details: { name: 'Kavya' } },
        },
      ]);

      await expect(
        service.getAssessmentLeaderboard('assessment-1', 'admin-auth', 'class'),
      ).resolves.toMatchObject({
        scope: 'class',
        className: '1 PUC',
        sectionName: '1-SCI-A',
        entries: [
          {
            rank: 1,
            studentId: 's4',
            sectionId: 'section-2',
            sectionName: '1-SCI-B',
          },
          {
            rank: 2,
            studentId: 's1',
            sectionId: 'section-1',
            sectionName: '1-SCI-A',
          },
          {
            rank: 2,
            studentId: 's5',
            sectionId: 'section-2',
            sectionName: '1-SCI-B',
          },
        ],
      });

      expect(prisma.assessment.findMany).toHaveBeenCalledWith({
        where: {
          subjectId: 'subject-1',
          category: 'UnitTest',
          name: 'Unit Test 1',
          maxMarks: 25,
          section: {
            classId: 'class-1',
            academicYearId: 'year-1',
          },
        },
        select: {
          id: true,
          sectionId: true,
          section: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      expect(prisma.mark.findMany).toHaveBeenCalledWith({
        where: {
          assessmentId: { in: ['assessment-1', 'assessment-2'] },
        },
        relationLoadStrategy: 'join',
        include: {
          student: {
            select: { id: true, details: { select: { name: true } } },
          },
        },
        orderBy: [{ marksObtained: 'desc' }, { createdAt: 'asc' }],
      });
    });

    it('restricts a teacher in class scope to sections they teach the subject in', async () => {
      asTeacher();
      withLeaderboardAssessment();
      (prisma.sectionSubjectTeacher.findFirst as jest.Mock).mockResolvedValue({
        id: 'ss-1',
      });
      (prisma.assessment.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.mark.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.getAssessmentLeaderboard(
          'assessment-1',
          'teacher-auth',
          'class',
        ),
      ).resolves.toMatchObject({ scope: 'class', entries: [] });

      expect(prisma.assessment.findMany).toHaveBeenCalledWith({
        where: {
          subjectId: 'subject-1',
          category: 'UnitTest',
          name: 'Unit Test 1',
          maxMarks: 25,
          section: {
            classId: 'class-1',
            academicYearId: 'year-1',
            subjects: {
              some: {
                subjectId: 'subject-1',
                teachers: { some: { teacherId: 'teacher-1' } },
              },
            },
          },
        },
        select: {
          id: true,
          sectionId: true,
          section: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('lets a student view class scope when their section is in the same class and year', async () => {
      asStudent('section-2');
      withLeaderboardAssessment();
      (prisma.section.findUnique as jest.Mock).mockResolvedValue({
        classId: 'class-1',
        academicYearId: 'year-1',
      });
      (prisma.assessment.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.mark.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.getAssessmentLeaderboard(
          'assessment-1',
          'student-auth',
          'class',
        ),
      ).resolves.toMatchObject({
        scope: 'class',
        entries: [],
      });

      expect(prisma.section.findUnique).toHaveBeenCalledWith({
        where: { id: 'section-2' },
        select: { classId: true, academicYearId: true },
      });
    });

    it('rejects a student in another class from class scope', async () => {
      asStudent('section-9');
      withLeaderboardAssessment();
      (prisma.section.findUnique as jest.Mock).mockResolvedValue({
        classId: 'class-2',
        academicYearId: 'year-1',
      });

      await expect(
        service.getAssessmentLeaderboard(
          'assessment-1',
          'student-auth',
          'class',
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.mark.findMany).not.toHaveBeenCalled();
    });
  });
});
