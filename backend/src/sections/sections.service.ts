import { LoggerService } from '@/logger/logger.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  ProfileRedisService,
  SectionsRedisService,
  TimetableRedisService,
} from '@/redis/redis.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@/generated/prisma';
import { SectionArray } from './types/section.type';
import type { AssignSubjectsDto, SetClassTeacherDto } from './dto';
import {
  ALL_SECTIONS_CACHE_KEY,
  PROFILE_CACHE_PREFIX,
  TEACHER_SECTIONS_CACHE_PREFIX,
  TIMETABLE_CACHE_PREFIX,
} from '@/common/utils/cache-keys';
import { resolveAuthIdentity } from '@/common/utils/auth-identity.util';
import type { UserRef } from '@/auth/types/auth-user.type';
import { resolveCurrentAcademicYearId } from '@/common/utils/academic-year.util';
import type { SectionsQueryDto } from './dto/sections-query.dto';

/** Section with student count for sorting. */
type SectionWithCount = Prisma.SectionGetPayload<{
  include: {
    class: true;
    academicYear: true;
    _count: { select: { students: { where: { isActive: true } } } };
  };
}>;

@Injectable()
export class SectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sectionsRedis: SectionsRedisService,
    private readonly profileRedis: ProfileRedisService,
    private readonly timetableRedis: TimetableRedisService,
    private readonly logger: LoggerService,
  ) {}

  async getMySections(
    userRef: UserRef,
    query: SectionsQueryDto = {},
  ): Promise<SectionArray> {
    this.logger.log('[sections-mine]');

    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'User not found',
    );
    const userId = identity.userId;

    // Daily teaching screens (attendance, marks, classes) should not offer a
    // section from a finished academic year: its roster is gone or archived,
    // and picking it by mistake silently navigates to a dead section.
    const includeAllYears = query.academicYear === 'all';
    const currentYearId = includeAllYears
      ? null
      : await resolveCurrentAcademicYearId(this.prisma);
    const cacheKey = `sections:teacher:${userId}:${
      includeAllYears ? 'all' : (currentYearId ?? 'none')
    }`;
    const cached = await this.sectionsRedis.get<SectionArray>(cacheKey);
    if (cached) return cached;

    const sections = await this.prisma.section.findMany({
      where: {
        ...(includeAllYears
          ? {}
          : { academicYearId: currentYearId ?? '__no_current_year__' }),
        OR: [
          { classTeacherId: userId },
          // Teachers now hold a subject through the `SectionSubjectTeacher` join
          // rows, not a single column, so this is a `some` through `teachers`.
          {
            subjects: {
              some: { teachers: { some: { teacherId: userId } } },
            },
          },
        ],
      },
      include: {
        class: true,
        academicYear: true,
        _count: { select: { students: { where: { isActive: true } } } },
      },
      orderBy: [{ class: { name: 'asc' } }, { name: 'asc' }],
    });

    const result: SectionArray = sections.map((s: SectionWithCount) => ({
      id: s.id,
      name: s.name,
      session: s.session,
      className: s.class.name,
      academicYearLabel: s.academicYear.label,
      academicYearStart: s.academicYear.startDate.getFullYear(),
      academicYearId: s.academicYearId,
      isClassTeacher: s.classTeacherId === userId,
      studentCount: s._count.students,
    }));

    await this.sectionsRedis.set<SectionArray>(cacheKey, result, 300);

    return result;
  }

  async getAllSections(
    userRef: UserRef,
    query: SectionsQueryDto = {},
  ): Promise<SectionArray> {
    this.logger.log('[sections-all]');

    // `isClassTeacher` is per-caller: the shared list cannot cache one
    // teacher's flag and hand it to everyone. Read the caller's own class-
    // teacher section and overlay it on the cached list below.
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'User not found',
    );

    const classTeacherSectionId = identity.classTeacherSectionId;

    const currentOnly = query.academicYear === 'current';
    const currentYearId = currentOnly
      ? await resolveCurrentAcademicYearId(this.prisma)
      : null;

    const cacheKey = ALL_SECTIONS_CACHE_KEY;
    const cached = await this.sectionsRedis.get<SectionArray>(cacheKey);
    if (cached) {
      return cached
        .filter(
          (section) => !currentOnly || section.academicYearId === currentYearId,
        )
        .map((section) => ({
          ...section,
          isClassTeacher: section.id === classTeacherSectionId,
        }));
    }

    const sections = await this.prisma.section.findMany({
      include: {
        class: true,
        academicYear: true,
        _count: { select: { students: { where: { isActive: true } } } },
      },
      orderBy: [
        { academicYear: { startDate: 'desc' } },
        { class: { name: 'asc' } },
        { name: 'asc' },
      ],
    });

    // Store a neutral flag: the shared cache is not any one caller's view.
    // Every response overlays `isClassTeacher` from the caller above.
    const result: SectionArray = sections.map((s: SectionWithCount) => ({
      id: s.id,
      name: s.name,
      session: s.session,
      className: s.class.name,
      academicYearLabel: s.academicYear.label,
      academicYearStart: s.academicYear.startDate.getFullYear(),
      academicYearId: s.academicYearId,
      isClassTeacher: false,
      studentCount: s._count.students,
    }));

    await this.sectionsRedis.set<SectionArray>(cacheKey, result, 300);

    return result
      .filter(
        (section) => !currentOnly || section.academicYearId === currentYearId,
      )
      .map((section) => ({
        ...section,
        isClassTeacher: section.id === classTeacherSectionId,
      }));
  }

  /**
   * Verifies the ids exist and are usable as staff.
   *
   * `role: 'Teacher'` matters: `Section.classTeacherId` and
   * `SectionSubjectTeacher.teacherId` both point at `User`, and both are used as
   * "who marks attendance here", so a Student or Admin id would silently
   * create an assignment that no attendance path honours.
   */
  private async assertAssignableTeachers(
    teacherIds: (string | null)[],
  ): Promise<void> {
    const ids = [...new Set(teacherIds.filter((id): id is string => !!id))];
    if (ids.length === 0) return;

    const teachers = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, role: true, isActive: true },
    });

    const byId = new Map(teachers.map((t) => [t.id, t]));

    const invalid = ids.filter((id) => byId.get(id)?.role !== 'Teacher');
    if (invalid.length > 0) {
      throw new BadRequestException(
        `Not an existing teacher: ${invalid.join(', ')}`,
      );
    }

    const inactive = ids.filter((id) => byId.get(id)?.isActive !== true);
    if (inactive.length > 0) {
      throw new BadRequestException(
        `Teacher is deactivated and cannot be assigned: ${inactive.join(', ')}`,
      );
    }
  }

  private async assertSectionExists(sectionId: string): Promise<void> {
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
      select: { id: true },
    });

    if (!section) {
      throw new NotFoundException(`Section ${sectionId} not found`);
    }
  }

  /**
   * Drops every cache an assignment change can affect.
   *
   * Two keys, not one. `getMySections` caches per teacher for 300s, so an
   * assignment change would otherwise leave a teacher unable to see a section
   * they were just given — or still able to see one they were just removed
   * from. The previous holder is invalidated too, otherwise their list keeps a
   * section they no longer staff.
   *
   * `sections:all` is the one that was missed. `getAllSections` returns the
   * same rows but includes `isClassTeacher`, derived from `classTeacherId` —
   * exactly the field `setClassTeacher` writes. So an admin assigning a class
   * teacher saw the change fail to appear in the section list for five minutes,
   * which reads as "the save did not work" and invites a second identical save.
   *
   * `me:*` is the other cache that embeds these rows: a profile carries the
   * teacher's `classTeacherOf` and `teachingSubjects`, and a student's
   * `section.classTeacher`. Clearing only `sections:*` left a reassigned
   * teacher showing their old class (or none) for the profile TTL. A class
   * teacher change also touches every student in that section, so the whole
   * profile namespace is invalidated rather than trying to resolve each
   * affected authId.
   */
  private async invalidateTeacherSectionCache(
    ...teacherIds: (string | null | undefined)[]
  ): Promise<void> {
    const ids = teacherIds.filter((id): id is string => typeof id === 'string');

    try {
      await this.sectionsRedis.delPattern(TEACHER_SECTIONS_CACHE_PREFIX);
      // `sections:all` carries `isClassTeacher`, so it goes stale on the very
      // write this method is called from.
      await this.sectionsRedis.del(ALL_SECTIONS_CACHE_KEY);
      // Profiles embed the section/class-teacher/subject assignments written
      // by both `setClassTeacher` and `assignSubjects`.
      await this.profileRedis.delPattern(PROFILE_CACHE_PREFIX);

      this.logger.log(
        `[sections-assign] invalidated section caches for ${ids.join(', ') || 'n/a'}`,
      );
    } catch (err) {
      // A stale section list is a UX annoyance, not a correctness problem, and
      // it expires within the TTL. Failing the write would be worse.
      this.logger.warn(
        `[sections-assign] cache invalidation failed: ${String(err)}`,
      );
    }
  }

  async setClassTeacher(sectionId: string, dto: SetClassTeacherDto) {
    this.logger.log('[sections-set-class-teacher]');

    await this.assertSectionExists(sectionId);
    await this.assertAssignableTeachers([dto.teacherId]);

    const previous = await this.prisma.section.findUnique({
      where: { id: sectionId },
      select: { classTeacherId: true },
    });

    try {
      const section = await this.prisma.section.update({
        where: { id: sectionId },
        data: { classTeacherId: dto.teacherId },
        select: { id: true, classTeacherId: true },
      });

      await this.invalidateTeacherSectionCache(
        previous?.classTeacherId,
        dto.teacherId,
      );

      return section;
    } catch (err) {
      // `Section.classTeacherId` is @unique: a teacher can only be class
      // teacher of one section, so this is a user error, not a server fault.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'That teacher is already the class teacher of another section',
        );
      }
      throw err;
    }
  }

  async assignSubjects(sectionId: string, dto: AssignSubjectsDto) {
    this.logger.log('[sections-assign-subjects]');

    await this.assertSectionExists(sectionId);

    const subjectIds = dto.assignments.map((a) => a.subjectId);
    const duplicateSubjects = subjectIds.filter(
      (id, i) => subjectIds.indexOf(id) !== i,
    );
    if (duplicateSubjects.length > 0) {
      throw new BadRequestException(
        `Duplicate subject in request: ${[...new Set(duplicateSubjects)].join(', ')}`,
      );
    }

    const subjects = await this.prisma.subject.findMany({
      where: { id: { in: subjectIds } },
      select: { id: true },
    });
    const knownSubjects = new Set(subjects.map((s) => s.id));
    const unknownSubjects = subjectIds.filter((id) => !knownSubjects.has(id));
    if (unknownSubjects.length > 0) {
      throw new BadRequestException(
        `Unknown subject(s): ${unknownSubjects.join(', ')}`,
      );
    }

    await this.assertAssignableTeachers([
      ...new Set(dto.assignments.flatMap((a) => a.teacherIds)),
    ]);

    // Dedupe per subject. The join table is unique on [sectionSubjectId,
    // teacherId], so the same teacher sent twice for one subject would abort the
    // whole transaction on P2002 — and it cannot mean anything different.
    const teacherIdsBySubject = new Map(
      dto.assignments.map((a) => [a.subjectId, [...new Set(a.teacherIds)]]),
    );

    // Capture the outgoing teachers before the rewrite, so a reassignment
    // invalidates the cache of whoever used to hold the subject too.
    const existing = await this.prisma.sectionSubject.findMany({
      where: { sectionId, subjectId: { in: subjectIds } },
      select: { subjectId: true, teachers: { select: { teacherId: true } } },
    });
    const previousTeachers = existing.flatMap((e) =>
      e.teachers.map((t) => t.teacherId),
    );

    await this.prisma.$transaction(async (tx) => {
      for (const a of dto.assignments) {
        const row = await tx.sectionSubject.upsert({
          where: {
            sectionId_subjectId: { sectionId, subjectId: a.subjectId },
          },
          // The row's existence is the assignment; its teachers live in the join
          // table, so there is nothing to update on the row itself.
          update: {},
          create: { sectionId, subjectId: a.subjectId },
          select: { id: true },
        });

        // Replace, not merge: the request is the complete teacher set for this
        // subject, so a teacher dropped from the picker has to disappear.
        await tx.sectionSubjectTeacher.deleteMany({
          where: { sectionSubjectId: row.id },
        });

        const teacherIds = teacherIdsBySubject.get(a.subjectId) ?? [];
        if (teacherIds.length > 0) {
          await tx.sectionSubjectTeacher.createMany({
            data: teacherIds.map((teacherId) => ({
              sectionSubjectId: row.id,
              teacherId,
            })),
          });
        }

        await tx.timetableSlot.updateMany({
          where: {
            sectionId,
            subjectId: a.subjectId,
            teacherId:
              teacherIds.length > 0 ? { notIn: teacherIds } : { not: null },
          },
          data: { teacherId: null },
        });
      }
    });

    await this.invalidateTeacherSectionCache(
      ...previousTeachers,
      ...[...teacherIdsBySubject.values()].flat(),
    );
    // Subject-teacher sets are part of both the student timetable (default
    // teacher fallback) and the teacher timetable (which sections they teach),
    // and this rewrite also clears stale explicit `teacherId`s on slots.
    try {
      await this.timetableRedis.delPattern(TIMETABLE_CACHE_PREFIX);
    } catch (err) {
      this.logger.warn(
        `[sections-assign] timetable cache invalidation failed: ${String(err)}`,
      );
    }

    return this.getSectionAssignments(sectionId);
  }

  async getSectionAssignments(sectionId: string) {
    this.logger.log('[section-assignments]');

    await this.assertSectionExists(sectionId);

    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
      select: {
        id: true,
        name: true,
        session: true,
        classTeacher: {
          select: { id: true, details: { select: { name: true } } },
        },
        subjects: {
          select: {
            subjectId: true,
            subject: { select: { name: true, hasPractical: true } },
            teachers: {
              select: {
                teacher: {
                  select: { id: true, details: { select: { name: true } } },
                },
              },
            },
          },
          orderBy: { subject: { name: 'asc' } },
        },
      },
    });

    if (!section) {
      throw new NotFoundException(`Section ${sectionId} not found`);
    }

    return {
      sectionId: section.id,
      sectionName: section.name,
      session: section.session,
      classTeacher: section.classTeacher
        ? {
            id: section.classTeacher.id,
            name: section.classTeacher.details?.name ?? null,
          }
        : null,
      subjects: section.subjects.map((s) => ({
        subjectId: s.subjectId,
        subjectName: s.subject.name,
        hasPractical: s.subject.hasPractical,
        // Sorted by name so the UI order is stable rather than following the
        // database's insertion order for the join rows.
        teachers: s.teachers
          .map((t) => ({
            id: t.teacher.id,
            name: t.teacher.details?.name ?? null,
          }))
          .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')),
      })),
    };
  }
}
