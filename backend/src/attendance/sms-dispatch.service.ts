import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AttendanceStatus, NotificationType } from '@/generated/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';
import { resolveCurrentAcademicYearId } from '@/common/utils/academic-year.util';
import { toDayKey, zonedToday } from '@/common/utils/date.util';
import {
  sectionDisplayName,
  sectionStream,
} from '@/common/utils/section-session.util';

interface SmsStudent {
  studentId: string;
  contactNumber: string;
  name: string;
  class: string;
  section: string;
}

export interface DispatchResult {
  date: string;
  skipped?: string;
  posted: number;
  sectionsSubmitted: number;
  sectionsPending: string[];
  skippedMissingPhone: number;
}

export interface AlertCheckResult {
  date: string;
  alerted: boolean;
  reason?: string;
  ageMinutes?: number;
  adminsAlerted?: number;
}

const POST_ATTEMPTS = 3;
const POST_RETRY_DELAYS_MS = [0, 2_000, 5_000];
const POST_TIMEOUT_MS = 30_000;
const SUMMARY_TIMEOUT_MS = 15_000;

/**
 * VimaSMS integration.
 *
 * Triggered by Cloud Scheduler:
 *  - POST /v1/internal/attendance/sms-dispatch (10:00 Asia/Kolkata, configurable
 *    in deploy.sh) posts today's absentees for sections whose attendance is
 *    fully submitted. Holidays/non-working days are skipped. Sections with
 *    unsubmitted attendance are left out and logged.
 *  - POST /v1/internal/attendance/sms-alert-check (every 5 minutes) alerts
 *    admins in-app/push if the phone has not claimed a group within
 *    SMS_ALERT_AFTER_MINUTES (default 15) of the batch being posted.
 */
@Injectable()
export class SmsDispatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationService,
  ) {}

  private serverUrl(): string {
    const raw = this.config.get<string>('SMS_SERVER_URL')?.trim();
    if (!raw) {
      throw new ServiceUnavailableException('SMS_SERVER_URL is not configured');
    }
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new ServiceUnavailableException(
        'SMS_SERVER_URL is not a valid URL',
      );
    }
    if (url.protocol !== 'https:') {
      throw new ServiceUnavailableException('SMS_SERVER_URL must use HTTPS');
    }
    return raw.replace(/\/+$/, '');
  }

  private apiKey(): string {
    const key = this.config.get<string>('SMS_NNPU_API_KEY')?.trim();
    if (!key) {
      throw new ServiceUnavailableException(
        'SMS_NNPU_API_KEY is not configured',
      );
    }
    return key;
  }

  private alertAfterMinutes(): number {
    const raw = this.config.get<string | number>('SMS_ALERT_AFTER_MINUTES');
    const value = Number(raw ?? 15);
    return Number.isFinite(value) && value > 0 ? value : 15;
  }

  private normalizePhone(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const cleaned = raw.replace(/[\s\-()]/g, '').trim();
    return /^\+?[0-9]{10,15}$/.test(cleaned) ? cleaned : null;
  }

  private classLabel(className: string): string {
    if (className === '1') return 'I PUC';
    if (className === '2') return 'II PUC';
    if (/^[0-9]+$/.test(className)) {
      return `${'I'.repeat(Number(className))} PUC`;
    }
    return className;
  }

  private sectionLabel(session: string): string {
    const stream = sectionStream(session);
    const label = sectionDisplayName(session);
    return [stream, label].filter(Boolean).join(' ');
  }

  private async postAbsentees(
    baseUrl: string,
    apiKey: string,
    date: string,
    students: SmsStudent[],
  ): Promise<void> {
    const body = JSON.stringify({ date, students });
    let lastError = 'unknown error';

    for (let attempt = 0; attempt < POST_ATTEMPTS; attempt += 1) {
      const delay = POST_RETRY_DELAYS_MS[attempt] ?? 0;
      if (delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }

      try {
        const res = await fetch(`${baseUrl}/api/absentees`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': apiKey,
          },
          body,
          signal: AbortSignal.timeout(POST_TIMEOUT_MS),
        });

        if (res.ok) {
          this.logger.log(
            `[sms-dispatch] posted ${students.length} absentees for ${date} (attempt ${attempt + 1})`,
          );
          return;
        }

        lastError = `HTTP ${res.status}`;
        // 4xx (except timeout/rate-limit) will not improve by retrying.
        if (
          res.status >= 400 &&
          res.status < 500 &&
          res.status !== 408 &&
          res.status !== 429
        ) {
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }

      this.logger.warn(
        `[sms-dispatch] POST absentees failed (attempt ${attempt + 1}/${POST_ATTEMPTS}): ${lastError}`,
      );
    }

    this.logger.error(
      `[sms-dispatch] could not post absentees for ${date} after ${POST_ATTEMPTS} attempt(s): ${lastError}`,
    );
    // Propagate so Cloud Scheduler retries the internal job too; the POST is
    // idempotent on the SMS server.
    throw new ServiceUnavailableException(
      'Could not reach VimaSMS server; the job will be retried',
    );
  }

  async dispatchDailyAbsentees(): Promise<DispatchResult> {
    const today = zonedToday();
    const date = toDayKey(today);

    const calendarDay = await this.prisma.academicCalendarDay.findUnique({
      where: { date: today },
    });
    if (!calendarDay || calendarDay.type !== 'Working') {
      const reason = `not a working day (${calendarDay?.type ?? 'no calendar entry'})`;
      this.logger.log(`[sms-dispatch] skipping ${date}: ${reason}`);
      return {
        date,
        skipped: reason,
        posted: 0,
        sectionsSubmitted: 0,
        sectionsPending: [],
        skippedMissingPhone: 0,
      };
    }

    const baseUrl = this.serverUrl();
    const apiKey = this.apiKey();

    const currentYearId = await resolveCurrentAcademicYearId(this.prisma);
    if (!currentYearId) {
      this.logger.log('[sms-dispatch] no current academic year, skipping');
      return {
        date,
        skipped: 'no current academic year',
        posted: 0,
        sectionsSubmitted: 0,
        sectionsPending: [],
        skippedMissingPhone: 0,
      };
    }

    const sections = await this.prisma.section.findMany({
      where: {
        academicYearId: currentYearId,
        students: { some: { isActive: true } },
      },
      select: {
        id: true,
        name: true,
        session: true,
        class: { select: { name: true } },
        _count: { select: { students: { where: { isActive: true } } } },
      },
      orderBy: { name: 'asc' },
    });

    if (sections.length === 0) {
      this.logger.log('[sms-dispatch] no active sections, skipping');
      return {
        date,
        skipped: 'no active sections',
        posted: 0,
        sectionsSubmitted: 0,
        sectionsPending: [],
        skippedMissingPhone: 0,
      };
    }

    // Attendance is "submitted" for a section when every active student has a
    // row for today whose status is no longer NotMarked (Present/Absent/Late).
    const markedCounts = await this.prisma.attendance.groupBy({
      by: ['sectionId'],
      where: {
        date: today,
        status: { not: AttendanceStatus.NotMarked },
        student: { isActive: true },
      },
      _count: true,
    });
    const markedBySection = new Map(
      markedCounts.map((m) => [m.sectionId, m._count]),
    );

    const submitted = sections.filter(
      (s) =>
        s._count.students > 0 &&
        (markedBySection.get(s.id) ?? 0) >= s._count.students,
    );
    const pending = sections.filter((s) => !submitted.includes(s));
    const sectionsPending = pending.map((s) => s.name);

    if (pending.length > 0) {
      // Log exactly which classes have not submitted so the office can chase
      // them; those classes are left out of today's SMS batch.
      this.logger.warn(
        `[sms-dispatch] ${date} attendance not fully submitted, leaving out: ${sectionsPending.join(', ')}`,
      );
    }

    const sectionById = new Map(submitted.map((s) => [s.id, s]));
    const absentees =
      submitted.length === 0
        ? []
        : await this.prisma.attendance.findMany({
            where: {
              date: today,
              status: AttendanceStatus.Absent,
              sectionId: { in: submitted.map((s) => s.id) },
            },
            select: {
              studentId: true,
              sectionId: true,
              student: {
                select: {
                  isActive: true,
                  details: { select: { name: true, parentPhone: true } },
                },
              },
            },
            orderBy: { studentId: 'asc' },
          });

    const students: SmsStudent[] = [];
    let skippedMissingPhone = 0;

    for (const row of absentees) {
      if (!row.student.isActive) continue;
      const section = sectionById.get(row.sectionId);
      if (!section) continue;

      const phone = this.normalizePhone(row.student.details?.parentPhone);
      if (!phone) {
        skippedMissingPhone += 1;
        // Never log the phone number (it is missing anyway); studentId is safe
        // and enough for the office to fix the record.
        this.logger.warn(
          `[sms-dispatch] skipping absent student ${row.studentId}: missing or invalid parentPhone`,
        );
        continue;
      }

      students.push({
        studentId: row.studentId,
        contactNumber: phone,
        name: row.student.details?.name?.trim() || 'Student',
        class: this.classLabel(section.class.name),
        section: this.sectionLabel(section.session),
      });
    }

    await this.postAbsentees(baseUrl, apiKey, date, students);

    this.logger.log(
      `[sms-dispatch] done ${date}: sections=${submitted.length}/${sections.length} absentees=${students.length} pendingSections=${sectionsPending.length} skippedMissingPhone=${skippedMissingPhone}`,
    );

    return {
      date,
      posted: students.length,
      sectionsSubmitted: submitted.length,
      sectionsPending,
      skippedMissingPhone,
    };
  }

  async checkSenderClaimAlert(): Promise<AlertCheckResult> {
    const today = zonedToday();
    const date = toDayKey(today);
    const baseUrl = this.serverUrl();
    const apiKey = this.apiKey();

    const res = await fetch(`${baseUrl}/api/batches/today/summary`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(SUMMARY_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new ServiceUnavailableException(
        `VimaSMS summary request failed (HTTP ${res.status})`,
      );
    }

    const summary = (await res.json()) as {
      exists?: boolean;
      claimed?: boolean;
      createdAt?: string | null;
      counts?: { total?: number };
    };

    const total = summary.counts?.total ?? 0;
    if (!summary.exists || total === 0) {
      return { date, alerted: false, reason: 'no_batch' };
    }
    if (summary.claimed) {
      return { date, alerted: false, reason: 'claimed' };
    }
    if (!summary.createdAt) {
      return { date, alerted: false, reason: 'missing_created_at' };
    }

    const createdAtMs = Date.parse(summary.createdAt);
    if (Number.isNaN(createdAtMs)) {
      return { date, alerted: false, reason: 'invalid_created_at' };
    }
    const ageMinutes = (Date.now() - createdAtMs) / 60_000;
    const threshold = this.alertAfterMinutes();
    if (ageMinutes < threshold) {
      return { date, alerted: false, reason: 'within_window', ageMinutes };
    }

    const admins = await this.prisma.user.findMany({
      where: { role: 'Admin', isActive: true },
      select: { id: true },
    });
    if (admins.length === 0) {
      this.logger.warn('[sms-dispatch] no active admins to alert');
      return { date, alerted: false, reason: 'no_admins', ageMinutes };
    }

    const adminIds = admins.map((a) => a.id);
    const dayEnd = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const already = await this.prisma.notification.findMany({
      where: {
        userId: { in: adminIds },
        type: NotificationType.SmsSenderAlert,
        createdAt: { gte: today, lt: dayEnd },
      },
      select: { userId: true },
    });
    const notified = new Set(already.map((n) => n.userId));
    const toAlert = adminIds.filter((id) => !notified.has(id));

    if (toAlert.length === 0) {
      return { date, alerted: false, reason: 'already_alerted', ageMinutes };
    }

    await this.notifications.notifyUsers(
      toAlert,
      NotificationType.SmsSenderAlert,
      'VimaSMS phone has not started sending',
      `The college phone has not claimed today's absentee batch (${total} students) yet. Check the phone.`,
    );

    this.logger.warn(
      `[sms-dispatch] alerted ${toAlert.length} admin(s): phone has not claimed ${date} batch after ${Math.floor(ageMinutes)} min`,
    );

    return {
      date,
      alerted: true,
      ageMinutes,
      adminsAlerted: toAlert.length,
    };
  }
}
