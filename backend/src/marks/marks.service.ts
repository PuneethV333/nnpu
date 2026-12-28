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
import { AttendanceRedisService } from '@/redis/redis.service';
import { STUDENT_PERFORMANCE_CACHE_PREFIX } from '@/common/utils/cache-keys';
import { NotificationType } from '@/generated/prisma';
import { resolveAuthIdentity } from '@/common/utils/auth-identity.util';
import { studentSubjectNames } from '@/common/utils/student-subjects.util';
import type { AuthenticatedUser, UserRef } from '@/auth/types/auth-user.type';
import type { LeaderboardScope } from './dto/leaderboard-query.dto';

@Injectable()
export class MarksService {
  constructor(
    private readonly logger: LoggerService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly redis: AttendanceRedisService,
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

  private async allowedSubjectsForStudent(
    identity: AuthenticatedUser,
  ): Promise<Set<string> | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: identity.userId },
      select: {
        language: true,
        combination: { select: { code: true, idCode: true } },
      },
    });

    return studentSubjectNames(
      user?.combination?.code ?? user?.combination?.idCode,
      user?.language ?? identity.language,
    );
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
      include: { subject: { select: { name: true } } },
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

    // Marks belong to a subject a student actually takes. A section mixes
    // combinations and second languages, so membership of the section alone
    // is not enough — e.g. a PCMB student must not receive Computer Science
    // marks, and only Kannada students get Kannada marks.
    if (assessment.subject?.name) {
      const subjectName = assessment.subject.name;
      const students = await this.prisma.user.findMany({
        where: {
          sectionId: assessment.sectionId,
          role: 'Student',
          isActive: true,
          id: { in: dto.entries.map((e) => e.studentId) },
        },
        select: {
          id: true,
          language: true,
          combination: { select: { code: true, idCode: true } },
        },
      });
      const allowedByStudent = new Map(
        students.map((student) => [
          student.id,
          studentSubjectNames(
            student.combination?.code ?? student.combination?.idCode,
            student.language,
          ),
        ]),
      );
      const ineligible = dto.entries.filter((entry) => {
        const allowed = allowedByStudent.get(entry.studentId);
        return (
          allowed !== null && allowed !== undefined && !allowed.has(subjectName)
        );
      });
      if (ineligible.length > 0) {
        throw new BadRequestException(
          `These students are not enrolled in ${subjectName}: ${ineligible
            .map((e) => e.studentId)
            .join(', ')}`,
        );
      }
    }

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

    await this.redis.delPattern(STUDENT_PERFORMANCE_CACHE_PREFIX);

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
   * `scope = 'section'` ranks the assessment's own section. `scope = 'class'`
   * ranks all sections in the same class + academic year that have the same
   * exam (matching subject, category, name and max marks), so comparable
   * sections combine into one class-wide ranking.
   *
   * Authorization: Admin and the assigned subject teacher can see any
   * assessment they already have access to; a Student may only see the
   * leaderboard for an assessment in their own section (or their own class
   * cohort when scope is `class`), so it cannot be used to enumerate another
   * section's results.
   */
  async getAssessmentLeaderboard(
    assessmentId: string,
    userRef: UserRef,
    scope: LeaderboardScope = 'section',
  ) {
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
        category: true,
        sectionId: true,
        subjectId: true,
        maxMarks: true,
        subject: { select: { name: true } },
        section: {
          select: {
            id: true,
            name: true,
            classId: true,
            academicYearId: true,
            class: { select: { name: true } },
          },
        },
      },
    });

    if (!assessment) {
      throw new NotFoundException(`Assessment ${assessmentId} not found`);
    }

    if (role === 'Student') {
      if (scope === 'class') {
        const callerSection = callerSectionId
          ? await this.prisma.section.findUnique({
              where: { id: callerSectionId },
              select: { classId: true, academicYearId: true },
            })
          : null;

        if (
          !callerSection ||
          callerSection.classId !== assessment.section.classId ||
          callerSection.academicYearId !== assessment.section.academicYearId
        ) {
          throw new ForbiddenException(
            'You are not allowed to view this leaderboard',
          );
        }
      } else if (!callerSectionId || callerSectionId !== assessment.sectionId) {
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

    // Base assessment is always the section's own result; class scope adds one
    // matching exam per sibling section (the latest created if a section has
    // duplicate assessments with the same name/category/max).
    const selected = new Map<
      string,
      { assessmentId: string; sectionId: string; sectionName: string }
    >();
    selected.set(assessment.sectionId, {
      assessmentId: assessment.id,
      sectionId: assessment.sectionId,
      sectionName: assessment.section.name,
    });

    if (scope === 'class') {
      const siblings = await this.prisma.assessment.findMany({
        where: {
          subjectId: assessment.subjectId,
          category: assessment.category,
          name: assessment.name,
          maxMarks: assessment.maxMarks,
          section: {
            classId: assessment.section.classId,
            academicYearId: assessment.section.academicYearId,
            ...(role === 'Teacher'
              ? {
                  subjects: {
                    some: {
                      subjectId: assessment.subjectId,
                      teachers: { some: { teacherId: userId } },
                    },
                  },
                }
              : {}),
          },
        },
        select: {
          id: true,
          sectionId: true,
          section: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      for (const sibling of siblings) {
        if (!selected.has(sibling.sectionId)) {
          selected.set(sibling.sectionId, {
            assessmentId: sibling.id,
            sectionId: sibling.sectionId,
            sectionName: sibling.section.name,
          });
        }
      }
    }

    const selectedList = [...selected.values()];
    const assessmentMeta = new Map(
      selectedList.map((item) => [item.assessmentId, item]),
    );
    const assessmentIds = selectedList.map((item) => item.assessmentId);

    const marks = await this.prisma.mark.findMany({
      where: { assessmentId: { in: assessmentIds } },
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
      const meta = assessmentMeta.get(mark.assessmentId);

      return {
        rank: currentRank,
        studentId: mark.studentId,
        name: mark.student.details?.name ?? 'Student',
        marksObtained: mark.marksObtained,
        maxMarks: assessment.maxMarks,
        percentage,
        sectionId: meta?.sectionId ?? assessment.sectionId,
        sectionName: meta?.sectionName ?? assessment.section.name,
      };
    });

    return {
      assessmentId: assessment.id,
      assessmentName: assessment.name,
      subjectName: assessment.subject.name,
      maxMarks: assessment.maxMarks,
      scope,
      className: assessment.section.class.name,
      sectionId: assessment.sectionId,
      sectionName: assessment.section.name,
      entries,
    };
  }

  async getMyMarks(userRef: UserRef, subjectId?: string) {
    this.logger.log('[my-marks]');
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );
    const studentId = identity.userId;
    const allowedSubjects = await this.allowedSubjectsForStudent(identity);

    const marks = await this.prisma.mark.findMany({
      where: {
        studentId,
        ...(subjectId ? { assessment: { subjectId } } : {}),
      },
      relationLoadStrategy: 'join',
      include: { assessment: { include: { subject: true } } },
      orderBy: { assessment: { createdAt: 'desc' } },
    });

    return allowedSubjects
      ? marks.filter((mark) =>
          allowedSubjects.has(mark.assessment.subject.name),
        )
      : marks;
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
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );
    const { userId, role, sectionId } = identity;

    if (role !== 'Student') {
      throw new ForbiddenException(
        'Only students can view pending assessments',
      );
    }

    if (!sectionId) {
      return [];
    }

    const allowedSubjects = await this.allowedSubjectsForStudent(identity);

    const assessments = await this.prisma.assessment.findMany({
      where: {
        sectionId,
        ...(allowedSubjects
          ? { subject: { name: { in: [...allowedSubjects] } } }
          : {}),
      },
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
