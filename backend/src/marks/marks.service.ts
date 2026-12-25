import { LoggerService } from '@/logger/logger.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateAssessmentDto } from './dto/create-assessment.dto';
import { EnterMarksDto } from './dto/enter-marks.dto';
import {
  assertNoDuplicateStudents,
  assertStudentsInSection,
} from '@/common/utils/section-students.util';
import { SubjectResultDto, SubjectResultSchema } from './types/reportCard.type';
import { NotificationService } from '@/notification/notification.service';
import { NotificationType } from '@/generated/prisma';
import { resolveAuthIdentity } from '@/common/utils/auth-identity.util';
import type { UserRef } from '@/auth/types/auth-user.type';

@Injectable()
export class MarksService {
  constructor(
    private readonly logger: LoggerService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  private async assertAssignedTeacher(
    sectionId: string,
    subjectId: string,
    userId: string,
    role: string,
  ): Promise<void> {
    if (role === 'Admin') return;

    // "Assigned" is membership of the teacher set now, not equality with a
    // single column — any one of a subject's teachers may enter its marks.
    const assignment = await this.prisma.sectionSubjectTeacher.findFirst({
      where: { teacherId: userId, sectionSubject: { sectionId, subjectId } },
      select: { id: true },
    });

    if (!assignment) {
      throw new ForbiddenException(
        'You are not the assigned teacher for this subject',
      );
    }
  }

  /**
   * Section-level counterpart to `assertAssignedTeacher`, for endpoints where the
   * subject is optional. Without it, omitting `subjectId` skipped authorization
   * entirely and returned every assessment in the section to any logged-in user.
   */
  private async assertAssignedToSection(
    sectionId: string,
    userId: string,
    role: string,
  ): Promise<void> {
    if (role === 'Admin') return;

    const assignment = await this.prisma.sectionSubjectTeacher.findFirst({
      where: { teacherId: userId, sectionSubject: { sectionId } },
      select: { id: true },
    });

    if (!assignment) {
      throw new ForbiddenException('You are not assigned to this section');
    }
  }

  async createAssessment(dto: CreateAssessmentDto, userRef: UserRef) {
    this.logger.log('[create-assessment]');
    const { userId, role } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    await this.assertAssignedTeacher(
      dto.sectionId,
      dto.subjectId,
      userId,
      role,
    );

    const subject = await this.prisma.subject.findUnique({
      where: { id: dto.subjectId },
    });

    if (!subject) {
      throw new BadRequestException('Subject not found');
    }

    if (dto.category === 'FinalPractical' && !subject.hasPractical) {
      throw new BadRequestException(
        `${subject.name} does not have a practical component`,
      );
    }

    return this.prisma.assessment.create({
      data: {
        name: dto.name,
        category: dto.category,
        subjectId: dto.subjectId,
        sectionId: dto.sectionId,
        maxMarks: dto.maxMarks,
        date: dto.date ? new Date(dto.date) : null,
      },
    });
  }

  async listAssessments(
    sectionId: string,
    subjectId: string | undefined,
    userRef: UserRef,
  ) {
    this.logger.log('[list-assessments]');
    const { userId, role } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    // With a subjectId we can use the strict subject-level check; without one
    // any assignment in the section is enough to justify seeing its assessments.
    if (subjectId) {
      await this.assertAssignedTeacher(sectionId, subjectId, userId, role);
    } else {
      await this.assertAssignedToSection(sectionId, userId, role);
    }

    return this.prisma.assessment.findMany({
      where: { sectionId, ...(subjectId ? { subjectId } : {}) },
      orderBy: { createdAt: 'asc' },
    });
  }

  async enterMarks(dto: EnterMarksDto, userRef: UserRef) {
    this.logger.log('[enter-marks]');
    const { userId, role } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const assessment = await this.prisma.assessment.findUnique({
      where: { id: dto.assessmentId },
    });

    if (!assessment) {
      throw new BadRequestException('Assessment not found');
    }

    await this.assertAssignedTeacher(
      assessment.sectionId,
      assessment.subjectId,
      userId,
      role,
    );

    const overMax = dto.entries.find(
      (e) => e.marksObtained > assessment.maxMarks,
    );

    if (overMax) {
      throw new BadRequestException(
        `Marks for student ${overMax.studentId} exceed max marks (${assessment.maxMarks})`,
      );
    }

    // The upsert below keys on [studentId, assessmentId], which carries no
    // section at all. Without these two checks the assigned teacher of section
    // A could submit section B's students and have the marks written against
    // their own section's assessment, and a duplicated studentId would be
    // silently overwritten by the later entry instead of erroring.
    assertNoDuplicateStudents(dto.entries.map((e) => e.studentId));

    await assertStudentsInSection(
      this.prisma,
      assessment.sectionId,
      dto.entries.map((e) => e.studentId),
    );

    await this.prisma.$transaction(
      dto.entries.map((entry) =>
        this.prisma.mark.upsert({
          where: {
            studentId_assessmentId: {
              studentId: entry.studentId,
              assessmentId: dto.assessmentId,
            },
          },
          update: {
            marksObtained: entry.marksObtained,
            remarks: entry.remarks,
            enteredById: userId,
          },
          create: {
            studentId: entry.studentId,
            assessmentId: dto.assessmentId,
            marksObtained: entry.marksObtained,
            remarks: entry.remarks,
            enteredById: userId,
          },
        }),
      ),
    );

    void this.notifications.notifyUsers(
      dto.entries.map((e) => e.studentId),
      NotificationType.MarksPublished,
      'Marks Published',
      `Your marks for ${assessment.name} have been published.`,
    );

    return { message: `Marks entered for ${dto.entries.length} students` };
  }

  /**
   * Marks already recorded for one assessment, keyed by nothing — the caller
   * pairs them with the roster by studentId.
   *
   * This exists because there was no read path for a teacher's own work:
   * `enterMarks` writes, `getMyMarks` is the student's own marks, and
   * `getFinalReport` is per-student-per-subject (so a teacher would need one
   * request per student). Without it a teacher can only ever open the entry
   * screen and overwrite what they previously entered, having no way to check
   * it first.
   *
   * Authorization is the same subject-level check `listAssessments` uses, so
   * this cannot be used to read another teacher's section.
   */
  async getAssessmentMarks(assessmentId: string, userRef: UserRef) {
    this.logger.log('[assessment-marks]');
    const { userId, role } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      select: { id: true, sectionId: true, subjectId: true },
    });

    if (!assessment) {
      throw new NotFoundException(`Assessment ${assessmentId} not found`);
    }

    await this.assertAssignedTeacher(
      assessment.sectionId,
      assessment.subjectId,
      userId,
      role,
    );

    return this.prisma.mark.findMany({
      where: { assessmentId },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Ranked leaderboard for one assessment (exam).
   *
   * Only students with a recorded mark appear; a student who has not sat the
   * exam has no result to rank. Ties share the same rank and the next rank
   * skips past them (1, 1, 3), which is how exam ranks are normally read.
   *
   * Authorization: Admin and the assigned subject teacher can see any
   * assessment they already have access to; a Student may only see the
   * leaderboard for an assessment in their own section, so it cannot be used
   * to enumerate another section's results.
   */
  async getAssessmentLeaderboard(assessmentId: string, userRef: UserRef) {
    this.logger.log('[assessment-leaderboard]');
    const {
      userId,
      role,
      sectionId: callerSectionId,
    } = await resolveAuthIdentity(this.prisma, userRef, 'user not found');

    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      select: {
        id: true,
        name: true,
        sectionId: true,
        subjectId: true,
        maxMarks: true,
        subject: { select: { name: true } },
      },
    });

    if (!assessment) {
      throw new NotFoundException(`Assessment ${assessmentId} not found`);
    }

    if (role === 'Student') {
      if (!callerSectionId || callerSectionId !== assessment.sectionId) {
        throw new ForbiddenException(
          'You are not allowed to view this leaderboard',
        );
      }
    } else {
      await this.assertAssignedTeacher(
        assessment.sectionId,
        assessment.subjectId,
        userId,
        role,
      );
    }

    const marks = await this.prisma.mark.findMany({
      where: { assessmentId },
      relationLoadStrategy: 'join',
      include: {
        student: {
          select: { id: true, details: { select: { name: true } } },
        },
      },
      // Stable tie-break on the earlier entry so equal marks keep a predictable
      // order rather than database row order.
      orderBy: [{ marksObtained: 'desc' }, { createdAt: 'asc' }],
    });

    let previousMarks: number | null = null;
    let currentRank = 0;
    const entries = marks.map((mark, index) => {
      if (previousMarks === null || mark.marksObtained !== previousMarks) {
        currentRank = index + 1;
        previousMarks = mark.marksObtained;
      }

      const percentage =
        assessment.maxMarks > 0
          ? Number(
              ((mark.marksObtained / assessment.maxMarks) * 100).toFixed(2),
            )
          : 0;

      return {
        rank: currentRank,
        studentId: mark.studentId,
        name: mark.student.details?.name ?? 'Student',
        marksObtained: mark.marksObtained,
        maxMarks: assessment.maxMarks,
        percentage,
      };
    });

    return {
      assessmentId: assessment.id,
      assessmentName: assessment.name,
      subjectName: assessment.subject.name,
      maxMarks: assessment.maxMarks,
      entries,
    };
  }

  async getMyMarks(userRef: UserRef, subjectId?: string) {
    this.logger.log('[my-marks]');
    const { userId: studentId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    return this.prisma.mark.findMany({
      where: {
        studentId,
        ...(subjectId ? { assessment: { subjectId } } : {}),
      },
      relationLoadStrategy: 'join',
      include: { assessment: { include: { subject: true } } },
      orderBy: { assessment: { createdAt: 'desc' } },
    });
  }

  async getFinalReport(studentId: string, subjectId: string, userRef: UserRef) {
    this.logger.log('[final-report]');
    const { userId, role } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const isSelf = role === 'Student' && userId === studentId;

    if (!isSelf && role !== 'Admin') {
      if (role !== 'Teacher') {
        throw new ForbiddenException('You are not allowed to view this report');
      }

      // A teacher may only read a report for a student they actually teach, for
      // the subject they teach them. The section comes from the *student's* row,
      // never from caller input, so this cannot be steered elsewhere. Previously
      // `role === 'Teacher'` alone was sufficient, which let any teacher read any
      // student's report for any subject.
      const student = await this.prisma.user.findUnique({
        where: { id: studentId },
        select: { sectionId: true },
      });

      if (!student?.sectionId) {
        throw new NotFoundException('Student not found');
      }

      await this.assertAssignedTeacher(
        student.sectionId,
        subjectId,
        userId,
        role,
      );
    }

    const marks = await this.prisma.mark.findMany({
      where: {
        studentId,
        assessment: {
          subjectId,
          category: { in: ['FinalTheory', 'FinalPractical', 'Internal'] },
        },
      },
      relationLoadStrategy: 'join',
      include: { assessment: true },
    });

    const total = marks.reduce((sum, m) => sum + m.marksObtained, 0);
    const maxTotal = marks.reduce((sum, m) => sum + m.assessment.maxMarks, 0);
    const percentage =
      maxTotal > 0 ? Number(((total / maxTotal) * 100).toFixed(2)) : 0;

    const res: SubjectResultDto = {
      studentId,
      subjectId,
      total,
      maxTotal,
      percentage,
      breakdown: marks.map((mark) => ({
        id: mark.id,
        marksObtained: mark.marksObtained,
        remarks: mark.remarks,
        assessment: {
          id: mark.assessment.id,
          name: mark.assessment.name,
          category: mark.assessment.category,
          maxMarks: mark.assessment.maxMarks,
          date: mark.assessment.date,
        },
      })),
    };

    return SubjectResultSchema.parse(res);
  }

  async getPendingAssessments(userRef: UserRef) {
    this.logger.log('[pending-assessments]');
    const { userId, role, sectionId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    if (role !== 'Student') {
      throw new ForbiddenException(
        'Only students can view pending assessments',
      );
    }

    if (!sectionId) {
      return [];
    }

    const assessments = await this.prisma.assessment.findMany({
      where: { sectionId },
      relationLoadStrategy: 'join',
      include: { subject: { select: { name: true } } },
    });

    const existing = await this.prisma.mark.findMany({
      where: {
        studentId: userId,
        assessmentId: { in: assessments.map((a) => a.id) },
      },
      select: { assessmentId: true },
    });

    const markedIds = new Set(existing.map((m) => m.assessmentId));

    return assessments
      .filter((a) => !markedIds.has(a.id))
      .map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        subjectName: a.subject.name,
      }));
  }

  async getMySubjects(sectionId: string, userRef: UserRef) {
    const { userId, role } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const data = await this.prisma.sectionSubject.findMany({
      where: {
        sectionId,
        // Admins can see every subject taught in the section (e.g. for
        // oversight); teachers only see subjects they are actually on.
        ...(role === 'Teacher'
          ? { teachers: { some: { teacherId: userId } } }
          : {}),
      },
      select: {
        subjectId: true,
        subject: { select: { name: true, hasPractical: true } },
      },
    });

    const result = data.map((x) => ({
      name: x.subject.name,
      hasPractical: x.subject.hasPractical,
      id: x.subjectId,
    }));

    return result;
  }
}
