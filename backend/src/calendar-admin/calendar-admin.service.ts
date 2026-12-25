import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  AttendanceStatus,
  DayType,
  NotificationType,
  Prisma,
} from '@/generated/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import {
  AttendanceRedisService,
  CalendarRedisService,
} from '@/redis/redis.service';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';
import {
  ATTENDANCE_CACHE_PREFIX,
  CALENDAR_CACHE_PREFIX,
} from '@/common/utils/cache-keys';
import { toDayKey } from '@/common/utils/date.util';
import { UpdateYearCalendarDto } from './dto/update-year-calendar.dto';
import { UpdateCalendarDayDto } from './dto/update-calendar-day.dto';
import {
  CalendarDayResult,
  UpdateYearCalendarResult,
} from './types/calendar-admin.types';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const WRITE_TIMEOUT_MS = 30_000;

interface CalendarRow {
  date: Date;
  type: DayType;
  label: string | null;
}

interface NormalizedDay {
  key: string;
  date: Date;
  type: DayType;
  label: string | null;
}

interface PendingChange {
  date: Date;
  type: DayType;
  label: string | null;
  existed: boolean;
  previousType: DayType | null;
}

@Injectable()
export class CalendarAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: CalendarRedisService,
    private readonly attendanceRedis: AttendanceRedisService,
    private readonly logger: LoggerService,
    private readonly notifications: NotificationService,
  ) {}

  /**
   * Parses a strict `YYYY-MM-DD` string into UTC midnight, rejecting
   * format-valid but non-existent dates such as 2026-02-30.
   */
  private parseDateOnly(value: string): Date | null {
    const match = DATE_ONLY_PATTERN.exec(value);
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (month < 1 || month > 12 || day < 1 || day > 31) return null;

    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(0, 0, 0, 0);

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }

    return date;
  }

  private daysInYear(year: number): number {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 366 : 365;
  }

  private normalizeLabel(label: string | null | undefined): string | null {
    if (label === null || label === undefined) return null;
    const trimmed = label.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  /**
   * Rejects a write that would turn a day with recorded attendance into a
   * non-working day. Applies to both existing rows being changed and newly
   * created rows: a day that already has marked attendance must not become
   * Holiday, Exam, or Weekend. Seeded rows are all `NotMarked`, so they do not
   * block the change. One query covers every date in the request; the distinct
   * keeps the result to one row per day even when a whole section was marked.
   */
  private async assertNoMarkedAttendanceOnWorkingToNonWorking(
    dates: Date[],
  ): Promise<void> {
    if (dates.length === 0) return;

    const marked = await this.prisma.attendance.findMany({
      where: {
        date: { in: dates },
        status: { not: AttendanceStatus.NotMarked },
      },
      select: { date: true },
      distinct: ['date'],
    });

    if (marked.length === 0) return;

    const markedKeys = new Set(marked.map((row) => toDayKey(row.date)));
    const blocked = dates
      .map((date) => toDayKey(date))
      .filter((key) => markedKeys.has(key))
      .sort()
      .slice(0, 10);

    if (blocked.length === 0) return;

    throw new ConflictException(
      `Cannot change ${blocked.join(', ')} to a non-Working day: attendance has already been marked on ${blocked.length === 1 ? 'that date' : 'those dates'}`,
    );
  }

  private async invalidateCaches(): Promise<void> {
    // Calendar and attendance caches now live in their own Redis databases, so
    // each prefix is cleared through its owning module's client.
    try {
      await this.redis.delPattern(CALENDAR_CACHE_PREFIX);
    } catch (err) {
      this.logger.warn(
        `[calendar-admin] could not invalidate ${CALENDAR_CACHE_PREFIX}: ${(err as Error).message}`,
      );
    }
    try {
      await this.attendanceRedis.delPattern(ATTENDANCE_CACHE_PREFIX);
    } catch (err) {
      this.logger.warn(
        `[calendar-admin] could not invalidate ${ATTENDANCE_CACHE_PREFIX}: ${(err as Error).message}`,
      );
    }
  }

  async updateYear(
    year: number,
    dto: UpdateYearCalendarDto,
  ): Promise<UpdateYearCalendarResult> {
    const errors: string[] = [];
    const seen = new Map<string, number>();
    const normalized: NormalizedDay[] = [];

    for (let index = 0; index < dto.days.length; index++) {
      const entry = dto.days[index];
      const at = `days[${index}]`;

      const date = this.parseDateOnly(entry.date);
      if (!date) {
        errors.push(`${at}: "${entry.date}" is not a valid calendar date`);
        continue;
      }

      const key = toDayKey(date);
      if (date.getUTCFullYear() !== year) {
        errors.push(`${at}: date "${entry.date}" is outside year ${year}`);
        continue;
      }

      if (!Object.values(DayType).includes(entry.type)) {
        errors.push(
          `${at}: type "${String(entry.type)}" is not a valid DayType`,
        );
        continue;
      }

      const firstIndex = seen.get(key);
      if (firstIndex !== undefined) {
        errors.push(
          `${at}: duplicate date "${key}" (first at days[${firstIndex}])`,
        );
        continue;
      }

      seen.set(key, index);
      normalized.push({
        key,
        date,
        type: entry.type,
        label: this.normalizeLabel(entry.label),
      });
    }

    if (errors.length > 0) {
      throw new BadRequestException(errors.join('; '));
    }

    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year, 11, 31));
    const existing = await this.prisma.academicCalendarDay.findMany({
      where: { date: { gte: start, lte: end } },
      select: { date: true, type: true, label: true },
    });
    const existingByKey = new Map<string, CalendarRow>(
      existing.map((row) => [toDayKey(row.date), row]),
    );

    const changes: PendingChange[] = [];
    let unchanged = 0;

    for (const day of normalized) {
      const prior = existingByKey.get(day.key);

      if (!prior) {
        changes.push({
          date: day.date,
          type: day.type,
          label: day.label,
          existed: false,
          previousType: null,
        });
        continue;
      }

      if (prior.type === day.type && (prior.label ?? null) === day.label) {
        unchanged++;
        continue;
      }

      changes.push({
        date: day.date,
        type: day.type,
        label: day.label,
        existed: true,
        previousType: prior.type,
      });
    }

    const workingToNonWorking = changes
      .filter(
        (change) =>
          change.type !== DayType.Working &&
          (!change.existed || change.previousType === DayType.Working),
      )
      .map((change) => change.date);

    await this.assertNoMarkedAttendanceOnWorkingToNonWorking(
      workingToNonWorking,
    );

    const created = changes.filter((change) => !change.existed).length;
    const updated = changes.filter((change) => change.existed).length;

    if (changes.length > 0) {
      const toCreate = changes.filter((change) => !change.existed);
      const updatesByBucket = new Map<
        string,
        { type: DayType; label: string | null; dates: Date[] }
      >();

      for (const change of changes) {
        if (!change.existed) continue;
        const key = `${change.type}\0${change.label ?? ''}\0${change.label === null ? '0' : '1'}`;
        const bucket = updatesByBucket.get(key);
        if (bucket) {
          bucket.dates.push(change.date);
        } else {
          updatesByBucket.set(key, {
            type: change.type,
            label: change.label,
            dates: [change.date],
          });
        }
      }

      // Batch writes instead of one upsert per day so a full 365/366-day year
      // executes in a handful of round trips rather than hitting the 30s
      // transaction timeout against a remote database.
      const operations: Prisma.PrismaPromise<Prisma.BatchPayload>[] = [];
      if (toCreate.length > 0) {
        operations.push(
          this.prisma.academicCalendarDay.createMany({
            data: toCreate.map((change) => ({
              date: change.date,
              type: change.type,
              label: change.label,
            })),
            skipDuplicates: true,
          }),
        );
      }

      for (const bucket of updatesByBucket.values()) {
        operations.push(
          this.prisma.academicCalendarDay.updateMany({
            where: { date: { in: bucket.dates } },
            data: { type: bucket.type, label: bucket.label },
          }),
        );
      }

      await this.prisma.$transaction(operations, { timeout: WRITE_TIMEOUT_MS });

      await this.invalidateCaches();

      // Notify users of Holiday/Exam changes, mirroring updateDay(). Fire and
      // forget: a push failure must not roll back the calendar write.
      for (const change of changes) {
        if (change.type !== DayType.Holiday && change.type !== DayType.Exam) {
          continue;
        }
        void this.notifyCalendarChange(
          toDayKey(change.date),
          change.type,
          change.label,
        );
      }
    }

    const daysInYear = this.daysInYear(year);
    const totalRowsAfterWrite = existingByKey.size + created;

    return {
      year,
      received: dto.days.length,
      created,
      updated,
      unchanged,
      daysInYear,
      daysWithoutRow: Math.max(0, daysInYear - totalRowsAfterWrite),
    };
  }

  async updateDay(
    dateParam: string,
    dto: UpdateCalendarDayDto,
  ): Promise<CalendarDayResult> {
    const date = this.parseDateOnly(dateParam);
    if (!date) {
      throw new BadRequestException(
        `"${dateParam}" is not a valid calendar date`,
      );
    }

    if (!Object.values(DayType).includes(dto.type)) {
      throw new BadRequestException(
        `type "${String(dto.type)}" is not a valid DayType`,
      );
    }

    const key = toDayKey(date);
    const label = this.normalizeLabel(dto.label);

    const existing = await this.prisma.academicCalendarDay.findUnique({
      where: { date },
      select: { type: true, label: true },
    });

    if (
      existing &&
      existing.type === dto.type &&
      (existing.label ?? null) === label
    ) {
      return { date: key, type: dto.type, label };
    }

    if (
      existing &&
      existing.type === DayType.Working &&
      dto.type !== DayType.Working
    ) {
      await this.assertNoMarkedAttendanceOnWorkingToNonWorking([date]);
    }

    await this.prisma.$transaction(
      [
        this.prisma.academicCalendarDay.upsert({
          where: { date },
          create: { date, type: dto.type, label },
          update: { type: dto.type, label },
        }),
      ],
      { timeout: WRITE_TIMEOUT_MS },
    );

    await this.invalidateCaches();

    if (dto.type === DayType.Holiday || dto.type === DayType.Exam) {
      void this.notifyCalendarChange(key, dto.type, label);
    }

    return { date: key, type: dto.type, label };
  }

  private async notifyCalendarChange(
    dateKey: string,
    type: DayType,
    label: string | null,
  ): Promise<void> {
    try {
      const users = await this.prisma.user.findMany({
        where: { isActive: true },
        select: { id: true },
      });
      const title =
        type === DayType.Holiday
          ? `Holiday: ${label ?? dateKey}`
          : `Exam Scheduled: ${label ?? dateKey}`;
      const body = label
        ? `${dateKey} has been marked as ${type} (${label}).`
        : `${dateKey} has been marked as ${type}.`;
      await this.notifications.notifyUsers(
        users.map((u) => u.id),
        NotificationType.NewAnnouncement,
        title,
        body,
      );
    } catch (err) {
      this.logger.warn(
        `[calendar-admin] failed to dispatch notification for ${dateKey}: ${String(err)}`,
      );
    }
  }
}
