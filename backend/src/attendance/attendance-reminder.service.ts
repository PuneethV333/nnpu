import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { FirebaseService } from '@/firebase/firebase.service';
import { zonedToday } from '@/common/utils/date.util';
import { resolveCurrentAcademicYearId } from '@/common/utils/academic-year.util';

@Injectable()
export class AttendanceReminderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly firebase: FirebaseService,
  ) {}

  // Triggered by Cloud Scheduler via POST /v1/internal/attendance/remind. The
  // scheduler job owns the 09:30 Mon-Sat Asia/Kolkata schedule now; the
  // AcademicCalendarDay check below still skips holidays. Saturday is included
  // because it is a working day.
  async remindPendingAttendance() {
    this.logger.log('[attendance-reminder] running');

    const today = zonedToday();

    const calendarDay = await this.prisma.academicCalendarDay.findUnique({
      where: { date: today },
    });

    if (!calendarDay || calendarDay.type !== 'Working') {
      this.logger.log('[attendance-reminder] not a working day, skipping');
      return;
    }

    // Reminders are for today's teaching sections, not for every section that
    // has ever existed. A finished year's section is still a row, and if it
    // happens to retain an active student its class teacher would be nagged
    // about a class nobody takes attendance for anymore.
    const currentYearId = await resolveCurrentAcademicYearId(this.prisma);
    const sections = await this.prisma.section.findMany({
      where: {
        classTeacherId: { not: null },
        classTeacher: { isActive: true },
        ...(currentYearId
          ? { academicYearId: currentYearId }
          : { id: '__no_current_year__' }),
      },
      select: {
        id: true,
        name: true,
        classTeacherId: true,
        class: { select: { name: true } },
        _count: { select: { students: { where: { isActive: true } } } },
      },
    });

    const markedCounts = await this.prisma.attendance.groupBy({
      by: ['sectionId'],
      where: { date: today, status: { not: 'NotMarked' } },
      _count: true,
    });
    const markedMap = new Map(markedCounts.map((m) => [m.sectionId, m._count]));

    const pending = sections.filter((s) => {
      const enrolled = s._count.students;
      const marked = markedMap.get(s.id) ?? 0;
      return enrolled > 0 && marked < enrolled;
    });

    if (pending.length === 0) {
      this.logger.log('[attendance-reminder] nothing pending');
      return;
    }

    // Idempotency: Cloud Scheduler can retry a request (or the endpoint can be
    // invoked again after a timeout). Notification has no sectionId column, so
    // today's AttendancePending notifications for these teachers are matched
    // by section name in the body. Only sections not already notified today
    // get a new notification and push.
    const teacherIds = pending.map((s) => s.classTeacherId as string);
    const dayEnd = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const existingToday = await this.prisma.notification.findMany({
      where: {
        type: 'AttendancePending',
        userId: { in: teacherIds },
        createdAt: { gte: today, lt: dayEnd },
      },
      select: { userId: true, body: true },
    });

    const toNotify = pending.filter((s) => {
      const teacherId = s.classTeacherId as string;
      // Match the exact notification body, not a substring: section names can
      // be prefixes of one another (e.g. "1-SCI-A" vs "1-SCI-AB"), so `includes`
      // could suppress a notification for one section because another's was
      // already sent. The body is deterministic, so exact equality is safe.
      const expectedBody = `Attendance for ${s.name} hasn't been marked yet.`;
      return !existingToday.some(
        (n) => n.userId === teacherId && n.body === expectedBody,
      );
    });

    if (toNotify.length === 0) {
      this.logger.log(
        '[attendance-reminder] all pending sections already notified today',
      );
      return;
    }

    await this.prisma.notification.createMany({
      data: toNotify.map((s) => ({
        userId: s.classTeacherId as string,
        type: 'AttendancePending',
        title: 'Attendance not taken',
        // `Section.name` already embeds the class (e.g. "1-SCI-A").
        body: `Attendance for ${s.name} hasn't been marked yet.`,
      })),
    });

    const notifyTeacherIds = toNotify.map((s) => s.classTeacherId as string);
    const deviceTokens = await this.prisma.deviceToken.findMany({
      where: {
        userId: { in: notifyTeacherIds },
        user: { isActive: true },
      },
    });

    const tokensByTeacher = new Map<string, string[]>();
    for (const dt of deviceTokens) {
      const list = tokensByTeacher.get(dt.userId) ?? [];
      list.push(dt.token);
      tokensByTeacher.set(dt.userId, list);
    }

    const results = await Promise.all(
      toNotify.map((s) => {
        const tokens = tokensByTeacher.get(s.classTeacherId as string) ?? [];
        return this.firebase.sendPush(
          tokens,
          'Attendance not taken',
          // `Section.name` is already `${className}-${sessionKey}` (e.g.
          // "1-SCI-A"), so prefixing class.name again rendered "1-1-SCI-A".
          `${s.name} attendance is pending.`,
        );
      }),
    );

    const allInvalidTokens = results
      .filter((r): r is NonNullable<typeof r> => !!r)
      .flatMap((r) => r.invalidTokens);

    if (allInvalidTokens.length > 0) {
      // Only tokens FCM reported as unregistered or malformed reach this list
      // (FirebaseService filters transient failures), so deleting them is safe.
      // Deleting a token is destructive — it silently unsubscribes that teacher
      // until they re-register — so this must never run on a best guess.
      const removed = await this.prisma.deviceToken.deleteMany({
        where: { token: { in: allInvalidTokens } },
      });

      this.logger.log(
        `[attendance-reminder] cleaned up ${removed.count} unregistered device tokens`,
      );
    }

    this.logger.log(
      `[attendance-reminder] notified ${toNotify.length} class teachers`,
    );
  }
}
