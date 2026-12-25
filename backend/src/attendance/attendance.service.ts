import { LoggerService } from '@/logger/logger.service';
import { PrismaService } from '@/prisma/prisma.service';
import { AttendanceRedisService } from '@/redis/redis.service';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AttendanceArray, GetMyType } from './types/getMy.type';
import { AttendanceSummary } from './types/summary.type';
import type { RosterType, RosterArray } from './types/roster.type';
import {
  MarkAttendanceDto,
  MarkEntryDto,
  MarkableAttendanceStatus,
} from './dto/mark-attendance.dto';
import { AttendanceStatus, NotificationType, Prisma } from '@/generated/prisma';
import { NotificationService } from '@/notification/notification.service';
import { attendanceEditWindow } from './utils/edit-window.util';
import {
  assertNoDuplicateStudents,
  assertSectionAccess,
  assertStudentsInSection,
} from '@/common/utils/section-students.util';
import { zonedToday } from '@/common/utils/date.util';
import { resolveCurrentAcademicYearId } from '@/common/utils/academic-year.util';
import {
  ATTENDANCE_CACHE_PREFIX,
  STUDENT_PERFORMANCE_CACHE_PREFIX,
} from '@/common/utils/cache-keys';
import { AppConstants } from '@/common/constants/app.constants';
import {
  authIdFromRef,
  resolveAuthIdentity,
} from '@/common/utils/auth-identity.util';
import type { UserRef } from '@/auth/types/auth-user.type';

/**
 * Budget for the attendance write transaction.
 *
 * This is not decoration: Prisma's interactive-transaction default is 5000ms,
 * and against a remote database that budget is consumed by network round-trips
 * rather than by work. Raising it costs nothing when the batch is small and
 * is the difference between succeeding and returning 500 when it is not.
 */
const ATTENDANCE_WRITE_TIMEOUT_MS = 30_000;

@Injectable()
export class AttendanceService {
  constructor(
    private readonly redis: AttendanceRedisService,
    private readonly logger: LoggerService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly constants: AppConstants,
  ) {}

  /**
   * Resolves the caller and asserts they may act on this section.
   *
   * Passes `allowAnyTeacher` because attendance is a shared duty: any teacher
   * may mark any section, e.g. covering for an absent class teacher. Fees and
   * marks keep their stricter assignment checks.
   *
   * Returns the caller's userId so callers don't re-query auth.
   */
  private async assertSectionAccess(
    sectionId: string,
    userRef: UserRef,
  ): Promise<string> {
    return assertSectionAccess(this.prisma, sectionId, userRef, {
      allowAnyTeacher: true,
    });
  }

  // Triggered by Cloud Scheduler via POST /v1/internal/attendance/seed. The
  // scheduler job owns the 06:00 Asia/Kolkata schedule now; this method shares
  // `zonedToday()` with the reminder so both address the same `@db.Date` row —
  // they must agree, since Attendance is unique on [studentId, date].
  async seedDailyAttendance() {
    this.logger.log('[cron-seed-attendance] starting');

    const today = zonedToday();

    const calendarDay = await this.prisma.academicCalendarDay.findUnique({
      where: { date: today },
    });

    if (!calendarDay || calendarDay.type !== 'Working') {
      this.logger.log(
        `[cron-seed-attendance] skipping — today is ${calendarDay?.type ?? 'undefined'}`,
      );
      return;
    }

    // Only seed today's attendance for students actually placed in the
    // current academic year. Seeding a previous year's stragglers creates
    // rows for sections no teacher can even select anymore.
    const currentYearId = await resolveCurrentAcademicYearId(this.prisma);
    if (!currentYearId) {
      this.logger.log('[cron-seed-attendance] no current academic year');
      return;
    }

    const students = await this.prisma.user.findMany({
      where: {
        role: 'Student',
        isActive: true,
        section: { academicYearId: currentYearId },
      },
      select: { id: true, sectionId: true },
    });

    if (students.length === 0) {
      this.logger.log('[cron-seed-attendance] no active students found');
      return;
    }

    const result = await this.prisma.attendance.createMany({
      data: students.map((s) => ({
        studentId: s.id,
        sectionId: s.sectionId as string,
        date: today,
      })),
      skipDuplicates: true,
    });

    this.logger.log(
      `[cron-seed-attendance] seeded ${result.count} attendance rows for ${today.toISOString().slice(0, 10)}`,
    );
  }

  async getMy(userRef: UserRef, from: string, to: string): Promise<GetMyType> {
    this.logger.log('[my]');

    if (new Date(from) > new Date(to)) {
      throw new BadRequestException('from must be earlier than or equal to to');
    }

    const authId = authIdFromRef(userRef);
    const cacheKey = `attendance:user:${authId}:${from}:${to}`;
    const cached = await this.redis.get<AttendanceArray>(cacheKey);

    if (cached) {
      return {
        data: cached,
        source: 'redis',
      };
    }

    const { userId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'User not found',
    );

    const attendance: AttendanceArray = await this.prisma.attendance.findMany({
      where: {
        studentId: userId,
        date: {
          gte: new Date(from),
          lte: new Date(to),
        },
      },
      orderBy: {
        date: 'desc',
      },
      select: {
        id: true,
        studentId: true,
        sectionId: true,
        date: true,
        status: true,
        markedById: true,
      },
    });

    await this.redis.set<AttendanceArray>(cacheKey, attendance, 300);

    return {
      data: attendance,
      source: 'db',
    };
  }

  async mySummary(userRef: UserRef, from: string, to: string) {
    this.logger.log('[my-summary]');

    if (new Date(from) > new Date(to)) {
      throw new BadRequestException('from must be earlier than or equal to to');
    }

    const authId = authIdFromRef(userRef);
    const cacheKey = `attendance:summary:${authId}:${from}:${to}`;
    const cached = await this.redis.get<AttendanceSummary>(cacheKey);

    if (cached) {
      return { data: cached, source: 'redis' };
    }

    const { userId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'User not found',
    );

    const fromDate = new Date(from);
    const toDate = new Date(to);

    // Future working days must not count towards the denominator. They can never
    // be attended, so including them reported every in-progress month as a poor
    // attendance rate — on the 3rd of a 30-day month the ceiling was 10%.
    //
    // Today counts only once it has an attended record: before the 06:00 seed
    // runs, or before the teacher marks, today has no Present/Absent/Late record,
    // so it must not count against the student. Both the calendar count and the
    // attendance query are capped at today, and the rate is computed over days
    // that were actually marked (Present / Absent / Late), so unmarked days —
    // today included — are excluded from the denominator.
    const today = zonedToday();
    const countedToDate = toDate > today ? today : toDate;

    const [workingDays, grouped] = await Promise.all([
      this.prisma.academicCalendarDay.count({
        where: {
          type: 'Working',
          date: { gte: fromDate, lte: countedToDate },
        },
      }),
      this.prisma.attendance.groupBy({
        by: ['status'],
        where: {
          studentId: userId,
          date: { gte: fromDate, lte: countedToDate },
        },
        _count: true,
      }),
    ]);

    const counts = { Present: 0, Absent: 0, Late: 0, NotMarked: 0 };

    for (const g of grouped) {
      counts[g.status] = g._count;
    }

    const present = counts.Present + counts.Late;
    // Denominator = days actually marked. Today, before the seed or before
    // marking, has no attended record and must not count against the student.
    const marked = counts.Present + counts.Absent + counts.Late;
    const percentage =
      marked > 0 ? Number(((present / marked) * 100).toFixed(2)) : 0;

    const summary: AttendanceSummary = {
      from,
      to,
      workingDays,
      present: counts.Present,
      absent: counts.Absent,
      late: counts.Late,
      notMarked: counts.NotMarked,
      percentage,
    };

    await this.redis.set<AttendanceSummary>(cacheKey, summary, 300);

    return { data: summary, source: 'db' };
  }

  async getRoster(
    sectionId: string,
    date: string,
    userRef: UserRef,
  ): Promise<RosterType> {
    this.logger.log('[roster]');

    // Resolve the caller BEFORE the cache read: the roster cache is keyed by
    // section+date only, so it must not be served before the caller has been
    // resolved and authorised.
    await this.assertSectionAccess(sectionId, userRef);

    const dateObj = new Date(date);

    // Check the calendar before reading the cache: an admin can switch a
    // Working day to Holiday after its roster was cached, and that override
    // must take effect immediately rather than waiting for the roster TTL.
    const calendarDay = await this.prisma.academicCalendarDay.findUnique({
      where: { date: dateObj },
    });

    if (!calendarDay || calendarDay.type !== 'Working') {
      throw new BadRequestException(
        `Cannot mark attendance on a ${calendarDay?.type ?? 'undefined'} day`,
      );
    }

    const cacheKey = `attendance:roster:${sectionId}:${date}`;
    const cached = await this.redis.get<RosterArray>(cacheKey);
    if (cached) {
      return { data: cached, source: 'redis' };
    }

    // Read-only from here on: a GET must not seed or re-point rows. Every
    // current student is listed, left-joined with their attendance row for this
    // date, so transfer-ins and not-yet-seeded students appear as NotMarked
    // placeholders the teacher can mark. `markAttendance` creates or re-points
    // the actual rows on submit, so no write belongs here.
    const students = await this.prisma.user.findMany({
      where: { sectionId, role: 'Student', isActive: true },
      relationLoadStrategy: 'join',
      select: {
        id: true,
        details: { select: { name: true, profilePic: true } },
        studentAttendances: {
          where: { date: dateObj },
          select: {
            id: true,
            status: true,
            markedById: true,
            markedAt: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { details: { name: 'asc' } },
    });

    if (students.length === 0) {
      throw new BadRequestException('No students found in this section');
    }

    const roster: RosterArray = students.map((s) => {
      const row = s.studentAttendances[0];
      return {
        id: row?.id ?? `roster-${s.id}`,
        studentId: s.id,
        sectionId,
        date: dateObj,
        status: row?.status ?? AttendanceStatus.NotMarked,
        markedById: row?.markedById ?? null,
        markedAt: row?.markedAt ?? null,
        createdAt: row?.createdAt ?? dateObj,
        updatedAt: row?.updatedAt ?? dateObj,
        name: s.details?.name,
        profilePic: s.details?.profilePic,
      };
    });

    // fixed: was missing a TTL, so this key never expired on its own
    await this.redis.set<RosterArray>(cacheKey, roster, 300);

    return { data: roster, source: 'db' };
  }

  async markAttendance(dto: MarkAttendanceDto, userRef: UserRef) {
    this.logger.log('[mark]');

    // `NotMarked` is a system sentinel (the seeding cron creates rows without a
    // status, which defaults to it) and must never arrive from a client. The
    // DTO already rejects it at runtime; this guards the write itself so no
    // future caller can stamp `markedById`/`markedAt` onto an unmarked row.
    // Checked once for the whole batch, not per entry.
    //
    // The cast is required, and the reason is the point of this check:
    // `MarkableAttendanceStatus` excludes 'NotMarked' at the type level, so TS
    // already proves this comparison is impossible — for a *typed* caller. The
    // value here came off the wire as JSON, where those types no longer apply.
    if (
      dto.entries.some(
        (e) => (e.status as string) === AttendanceStatus.NotMarked,
      )
    ) {
      throw new BadRequestException('NotMarked is not a submittable status');
    }

    // Resolves the caller and validates the sectionId before any write.
    const teacherId = await this.assertSectionAccess(dto.sectionId, userRef);

    const dateObj = new Date(dto.date);

    // Attendance is only editable for the current school day and the day before
    // it. Previously the lock was keyed on `markedAt`, which meant a past date
    // that had never been marked had no lock whatsoever and stayed editable
    // forever, while a day marked late in the afternoon locked at 4pm the next
    // day regardless of which day it was. A date-based window is what the rule
    // actually means.
    const today = zonedToday();

    const graceDays = this.constants.attendanceEditGraceDays;

    // Same function getAttendanceStatus uses, so the UI and this endpoint can
    // never disagree about whether a day is editable.
    const editWindow = attendanceEditWindow(dateObj, graceDays, today);

    if (!editWindow.editable) {
      if (editWindow.reason === 'future') {
        throw new BadRequestException(
          'Cannot mark attendance for a future date',
        );
      }
      throw new ForbiddenException(
        `Attendance for ${dto.date} is locked — it can only be edited up to ${graceDays} day(s) after the date`,
      );
    }

    const calendarDay = await this.prisma.academicCalendarDay.findUnique({
      where: { date: dateObj },
    });

    if (!calendarDay || calendarDay.type !== 'Working') {
      throw new BadRequestException(
        `Cannot mark attendance on a ${calendarDay?.type ?? 'undefined'} day`,
      );
    }

    // Data-integrity check: reject entries for students who don't actually
    // belong to dto.sectionId. Without this, a submitted studentId from a
    // different section would upsert that student's attendance row onto the
    // wrong section (unique constraint is [studentId, date]), silently
    // corrupting their real record for that day.
    const submittedIds = dto.entries.map((e) => e.studentId);
    const uniqueSubmittedIds = [...new Set(submittedIds)];

    assertNoDuplicateStudents(submittedIds);
    const validIds = await assertStudentsInSection(
      this.prisma,
      dto.sectionId,
      submittedIds,
    );

    const omittedIds = [...validIds].filter(
      (id) => !uniqueSubmittedIds.includes(id),
    );
    if (omittedIds.length > 0) {
      throw new BadRequestException(
        'Attendance must include every active student in the selected section',
      );
    }

    const existingRows = await this.prisma.attendance.findMany({
      where: {
        date: dateObj,
        studentId: { in: uniqueSubmittedIds },
      },
    });

    const now = new Date();

    // Split the batch into "row already exists" and "row is new", which the
    // findMany above already told us — then collapse each half into as few
    // statements as possible.
    //
    // This used to be one `upsert` per student inside a single interactive
    // transaction. A section holds 125 students, so that is 125 sequential
    // statements sharing one 5000ms interactive-transaction budget. On
    // localhost that is instant and passes every test; against a remote
    // database each statement is a network round-trip and the whole request
    // dies with "A rollback cannot be executed on an expired transaction",
    // marking attendance for a real section impossible.
    //
    // Attendance has only three submittable statuses, so the update half needs
    // at most three statements — one per status — and the insert half needs one.
    // Four round-trips instead of 125, regardless of section size.
    const existingIds = new Set(existingRows.map((r) => r.studentId));

    // Rows the seeding cron created have `markedAt: null` — the cron inserts
    // them with no more than the date. Those still need a marking time the
    // first time a teacher actually marks them, which is what the old
    // `markedAt: existing?.markedAt ?? now` did: keep an existing stamp,
    // otherwise write one. An unconditional `updateMany` that simply omitted
    // markedAt would preserve an existing stamp but leave a cron row null
    // forever, so the two cases are split here rather than merged.
    const unstampedIds = new Set(
      existingRows.filter((r) => r.markedAt === null).map((r) => r.studentId),
    );

    const idsByStatus = new Map<MarkableAttendanceStatus, string[]>();
    const toCreate: MarkEntryDto[] = [];

    for (const entry of dto.entries) {
      if (existingIds.has(entry.studentId)) {
        const bucket = idsByStatus.get(entry.status);
        if (bucket) {
          bucket.push(entry.studentId);
        } else {
          idsByStatus.set(entry.status, [entry.studentId]);
        }
      } else {
        toCreate.push(entry);
      }
    }

    const writes: Prisma.PrismaPromise<unknown>[] = [];

    for (const [status, studentIds] of idsByStatus) {
      const keep = studentIds.filter((id) => !unstampedIds.has(id));
      const stamp = studentIds.filter((id) => unstampedIds.has(id));

      if (keep.length > 0) {
        writes.push(
          this.prisma.attendance.updateMany({
            where: { studentId: { in: keep }, date: dateObj },
            data: {
              status,
              markedById: teacherId,
              // The unique key is [studentId, date], which never mentions the
              // section. A student who transfers sections therefore updates the
              // row created under their *old* section, and without this the row
              // kept pointing at the section they are no longer in.
              sectionId: dto.sectionId,
            },
          }),
        );
      }

      if (stamp.length > 0) {
        writes.push(
          this.prisma.attendance.updateMany({
            where: { studentId: { in: stamp }, date: dateObj },
            data: {
              status,
              markedById: teacherId,
              sectionId: dto.sectionId,
              markedAt: now,
            },
          }),
        );
      }
    }

    if (toCreate.length > 0) {
      writes.push(
        this.prisma.attendance.createMany({
          data: toCreate.map((entry) => ({
            studentId: entry.studentId,
            sectionId: dto.sectionId,
            date: dateObj,
            status: entry.status,
            markedById: teacherId,
            markedAt: now,
          })),
          // Two teachers can pass the date window for the same section at the
          // same moment. Without this the loser's insert would violate the
          // [studentId, date] unique key and roll back the whole batch; the
          // winner's row already carries the answer, so skipping is correct.
          skipDuplicates: true,
        }),
      );
    }

    if (writes.length > 0) {
      await this.prisma.$transaction(writes, {
        timeout: ATTENDANCE_WRITE_TIMEOUT_MS,
        maxWait: ATTENDANCE_WRITE_TIMEOUT_MS,
      });
    }

    await this.redis.delPattern(ATTENDANCE_CACHE_PREFIX);
    await this.redis.delPattern(STUDENT_PERFORMANCE_CACHE_PREFIX);

    // Only notify students whose attendance actually changed. A Save submits
    // the whole roster, so a correction to one student (or pressing Save again
    // with nothing changed) used to push "attendance updated" to every student
    // in the section even though their own record was untouched. New rows and
    // rows moving off a seeded `NotMarked` placeholder both count as changes.
    const previousStatusByStudent = new Map(
      existingRows.map((row) => [row.studentId, row.status]),
    );
    const changedStudentIds = dto.entries
      .filter(
        (entry) =>
          previousStatusByStudent.get(entry.studentId) !== entry.status,
      )
      .map((entry) => entry.studentId);

    if (changedStudentIds.length > 0) {
      void this.notifications.notifyUsers(
        changedStudentIds,
        NotificationType.AttendanceUpdated,
        'Attendance Updated',
        `Your attendance for ${dto.date} has been updated.`,
      );
    }

    return { message: `Attendance marked for ${dto.entries.length} students` };
  }

  async getAttendanceStatus(sectionId: string, date: string, userRef: UserRef) {
    this.logger.log('[attendance-status]');

    await this.assertSectionAccess(sectionId, userRef);

    const dateObj = new Date(date);

    const calendarDay = await this.prisma.academicCalendarDay.findUnique({
      where: { date: dateObj },
    });

    if (!calendarDay || calendarDay.type !== 'Working') {
      throw new BadRequestException(
        `Cannot mark attendance on a ${calendarDay?.type ?? 'undefined'} day`,
      );
    }

    const currentStudents = await this.prisma.user.findMany({
      where: { sectionId, role: 'Student', isActive: true },
      select: { id: true },
    });
    const currentStudentIds = new Set(
      currentStudents.map((student) => student.id),
    );
    const rows = currentStudentIds.size
      ? await this.prisma.attendance.findMany({
          where: {
            date: dateObj,
            studentId: { in: [...currentStudentIds] },
          },
          select: { studentId: true, status: true, markedAt: true },
        })
      : [];
    const currentRows = rows.filter((row) =>
      currentStudentIds.has(row.studentId),
    );
    const rowsByStudent = new Map(
      currentRows.map((row) => [row.studentId, row]),
    );

    const isMarked =
      currentStudents.length > 0 &&
      currentStudents.every((student) => {
        const row = rowsByStudent.get(student.id);
        return row !== undefined && row.status !== 'NotMarked';
      });

    // Shares the predicate with markAttendance. This used to be "any row whose
    // markedAt is more than 24 hours old", which contradicted the write path's
    // calendar-day rule: a day marked at 08:00 yesterday read as LOCKED at 09:00
    // today while the API still accepted the edit, and an unmarked date two days
    // back read as OPEN while the API rejected it with 403.
    const isLocked = !attendanceEditWindow(
      dateObj,
      this.constants.attendanceEditGraceDays,
    ).editable;

    // still surface the earliest markedAt for display purposes
    const markedTimestamps = [...rowsByStudent.values()]
      .map((row) => row.markedAt)
      .filter((date): date is Date => date !== null)
      .sort((a, b) => a.getTime() - b.getTime());

    const markedAt = markedTimestamps[0] ?? null;

    return { isMarked, isLocked, markedAt };
  }
}
