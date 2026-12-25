import { BadRequestException, Injectable } from '@nestjs/common';
import { DayType, Role, Stream } from '@/generated/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import {
  CalendarRedisService,
  SectionsRedisService,
} from '@/redis/redis.service';
import { LoggerService } from '@/logger/logger.service';
import {
  ALL_SECTIONS_CACHE_KEY,
  CALENDAR_CACHE_PREFIX,
  TEACHER_SECTIONS_CACHE_PREFIX,
} from '@/common/utils/cache-keys';
import { toDayKey } from '@/common/utils/date.util';
import {
  SECTION_STREAM_PREFIX,
  sectionName,
  sectionSessionKey,
} from '@/common/utils/section-session.util';
import { SetupYearDto } from './dto/setup-year.dto';
import {
  SetupHolidayView,
  SetupSectionSummary,
  SetupYearResult,
} from './types/year-setup.types';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const WRITE_TIMEOUT_MS = 30_000;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const defaultFixedHolidaysForYear = (
  year: number,
): SetupHolidayView[] => [
  { date: `${year}-01-26`, label: 'Republic Day' },
  { date: `${year}-08-15`, label: 'Independence Day' },
  { date: `${year}-10-02`, label: 'Gandhi Jayanti' },
];

const parseDateOnly = (value: string): Date | null => {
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
};

const streamFromSession = (session: string): Stream | null => {
  const prefix = session.split('-')[0];
  const entry = (
    Object.entries(SECTION_STREAM_PREFIX) as [Stream, string][]
  ).find(([, value]) => value === prefix);
  return entry ? entry[0] : null;
};

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const buildDateRangeDays = (
  startDate: Date,
  endDate: Date,
  holidayByKey: Map<string, string>,
): { date: Date; key: string; type: DayType; label: string | null }[] => {
  const days: {
    date: Date;
    key: string;
    type: DayType;
    label: string | null;
  }[] = [];
  const cursor = new Date(startDate);

  while (cursor <= endDate) {
    const date = new Date(cursor);
    const key = toDayKey(date);
    const holidayLabel = holidayByKey.get(key);

    if (holidayLabel !== undefined) {
      days.push({ date, key, type: DayType.Holiday, label: holidayLabel });
    } else if (date.getUTCDay() === 0) {
      days.push({ date, key, type: DayType.Weekend, label: null });
    } else {
      days.push({ date, key, type: DayType.Working, label: null });
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return days;
};

const deriveAcademicYearBounds = (
  year: number,
  reference: { startDate: Date; endDate: Date } | null,
): { label: string; startDate: Date; endDate: Date } => {
  const label = `${year}-${String(year + 1).slice(-2)}`;

  if (reference) {
    const spanYears =
      reference.endDate.getUTCFullYear() - reference.startDate.getUTCFullYear();
    const startDate = new Date(
      Date.UTC(
        year,
        reference.startDate.getUTCMonth(),
        reference.startDate.getUTCDate(),
      ),
    );
    const endDate = new Date(
      Date.UTC(
        year + spanYears,
        reference.endDate.getUTCMonth(),
        reference.endDate.getUTCDate(),
      ),
    );
    return { label, startDate, endDate };
  }

  // Default PU academic year span (June 1 -> March 31 of next year).
  return {
    label,
    startDate: new Date(Date.UTC(year, 5, 1)),
    endDate: new Date(Date.UTC(year + 1, 2, 31)),
  };
};

interface DesiredSection {
  stream: Stream;
  session: string;
  name: string;
}

const buildDesiredSections = (
  className: string,
  scienceCount: number,
  commerceCount: number,
): DesiredSection[] => {
  const result: DesiredSection[] = [];

  for (let i = 0; i < scienceCount; i++) {
    const session = sectionSessionKey(Stream.Science, LETTERS[i]);
    result.push({
      stream: Stream.Science,
      session,
      name: sectionName(className, session),
    });
  }

  for (let i = 0; i < commerceCount; i++) {
    const session = sectionSessionKey(Stream.Commerce, LETTERS[i]);
    result.push({
      stream: Stream.Commerce,
      session,
      name: sectionName(className, session),
    });
  }

  return result;
};

@Injectable()
export class YearSetupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: CalendarRedisService,
    private readonly sectionsRedis: SectionsRedisService,
    private readonly logger: LoggerService,
  ) {}

  private normalizeHolidays(
    dto: SetupYearDto,
    minDate: Date,
    maxDate: Date,
  ): SetupHolidayView[] {
    const raw = dto.holidays ?? defaultFixedHolidaysForYear(dto.year);
    const errors: string[] = [];
    const seen = new Map<string, number>();
    const normalized: SetupHolidayView[] = [];

    for (let index = 0; index < raw.length; index++) {
      const entry = raw[index];
      const at = `holidays[${index}]`;
      const parsed = parseDateOnly(entry.date);

      if (!parsed) {
        errors.push(`${at}: "${entry.date}" is not a valid calendar date`);
        continue;
      }

      const key = toDayKey(parsed);
      if (parsed < minDate || parsed > maxDate) {
        errors.push(
          `${at}: date "${key}" is outside the calendar span (${toDayKey(minDate)} to ${toDayKey(maxDate)})`,
        );
        continue;
      }

      const label = entry.label.trim();
      if (!label) {
        errors.push(`${at}: label must not be empty`);
        continue;
      }

      const firstIndex = seen.get(key);
      if (firstIndex !== undefined) {
        errors.push(
          `${at}: duplicate holiday date "${key}" (first at holidays[${firstIndex}])`,
        );
        continue;
      }

      seen.set(key, index);
      normalized.push({ date: key, label });
    }

    if (errors.length > 0) {
      throw new BadRequestException(errors.join('; '));
    }

    return normalized.sort((a, b) => a.date.localeCompare(b.date));
  }

  private async invalidateCaches(): Promise<void> {
    const tasks: Promise<unknown>[] = [
      this.sectionsRedis.del(ALL_SECTIONS_CACHE_KEY),
      this.sectionsRedis.delPattern(TEACHER_SECTIONS_CACHE_PREFIX),
      this.redis.delPattern(CALENDAR_CACHE_PREFIX),
    ];

    const settled = await Promise.allSettled(tasks);
    for (const outcome of settled) {
      if (outcome.status === 'rejected') {
        const message =
          outcome.reason instanceof Error
            ? outcome.reason.message
            : String(outcome.reason);
        this.logger.warn(`[year-setup] cache invalidation failed: ${message}`);
      }
    }
  }

  async setupYear(dto: SetupYearDto): Promise<SetupYearResult> {
    const copyStaffing = dto.copyStaffing ?? true;
    const yearStartUtc = new Date(Date.UTC(dto.year, 0, 1));
    const yearEndUtc = new Date(Date.UTC(dto.year, 11, 31));
    const derivedLabel = `${dto.year}-${String(dto.year + 1).slice(-2)}`;

    const daysInYear = isLeapYear(dto.year) ? 366 : 365;

    const classOne = await this.prisma.class.findUnique({
      where: { name: '1' },
      select: { id: true, name: true },
    });

    if (!classOne) {
      throw new BadRequestException(
        'Class "1" (1st PUC) was not found. Seed classes before setting up a new year.',
      );
    }

    const desiredSections = buildDesiredSections(
      classOne.name,
      dto.scienceSections,
      dto.commerceSections,
    );

    const txResult = await this.prisma.$transaction(
      async (tx) => {
        // Look up the academic year by its unique label first. The old OR query
        // (label OR startDate within the calendar year) could match a different
        // year whose start date merely falls inside the current calendar year,
        // silently reusing the wrong record.
        let academicYear = await tx.academicYear.findUnique({
          where: { label: derivedLabel },
        });
        let academicYearCreated = false;
        let created = 0;

        if (!academicYear) {
          const reference = await tx.academicYear.findFirst({
            orderBy: { startDate: 'desc' },
            select: { startDate: true, endDate: true },
          });
          const bounds = deriveAcademicYearBounds(dto.year, reference);

          // Minimum 7 months (≈ 210 days) to ensure a valid academic span
          const minDurationMs = 7 * 30 * 24 * 60 * 60 * 1000;
          if (
            bounds.endDate.getTime() - bounds.startDate.getTime() <
            minDurationMs
          ) {
            throw new BadRequestException(
              `Derived academic year "${bounds.label}" (${toDayKey(bounds.startDate)} to ${toDayKey(bounds.endDate)}) is shorter than the minimum 7 months`,
            );
          }

          // Reject overlapping academic years before creating.
          const overlapping = await tx.academicYear.findFirst({
            where: {
              AND: [
                { startDate: { lte: bounds.endDate } },
                { endDate: { gte: bounds.startDate } },
              ],
            },
          });
          if (overlapping) {
            throw new BadRequestException(
              `Academic year "${derivedLabel}" (${toDayKey(bounds.startDate)} to ${toDayKey(bounds.endDate)}) overlaps with existing year "${overlapping.label}" (${toDayKey(overlapping.startDate)} to ${toDayKey(overlapping.endDate)})`,
            );
          }

          academicYear = await tx.academicYear.create({ data: bounds });
          academicYearCreated = true;
        }

        // The calendar spans from Jan 1 of dto.year to the academic year's end
        // date (which may reach into the following year). Validate and apply
        // holidays against that span, not just dto.year.
        const calendarEndUtc =
          academicYear.endDate > yearEndUtc ? academicYear.endDate : yearEndUtc;
        const holidays = this.normalizeHolidays(
          dto,
          yearStartUtc,
          calendarEndUtc,
        );
        const holidayByKey = new Map(holidays.map((h) => [h.date, h.label]));

        const priorYearSections = await tx.section.findMany({
          where: {
            classId: classOne.id,
            academicYearId: academicYear.id,
          },
          select: {
            id: true,
            name: true,
            session: true,
          },
        });
        const existingBySession = new Map(
          priorYearSections.map((s) => [s.session, s]),
        );

        const sectionsToCreate = desiredSections.filter(
          (item) => !existingBySession.has(item.session),
        );

        if (sectionsToCreate.length > 0) {
          await tx.section.createMany({
            data: sectionsToCreate.map((item) => ({
              name: item.name,
              classId: classOne.id,
              session: item.session,
              academicYearId: academicYear.id,
            })),
            skipDuplicates: true,
          });
        }

        const createdRows =
          sectionsToCreate.length > 0
            ? await tx.section.findMany({
                where: {
                  classId: classOne.id,
                  academicYearId: academicYear.id,
                  session: { in: sectionsToCreate.map((s) => s.session) },
                },
                select: {
                  id: true,
                  name: true,
                  session: true,
                },
              })
            : [];

        const copiedBySectionId = new Map<
          string,
          { subjects: number; teachers: number }
        >();

        if (copyStaffing && createdRows.length > 0) {
          const previousYear = await tx.academicYear.findFirst({
            where: { startDate: { lt: academicYear.startDate } },
            orderBy: { startDate: 'desc' },
            select: { id: true },
          });

          if (previousYear) {
            const sourceSections = await tx.section.findMany({
              where: {
                classId: classOne.id,
                academicYearId: previousYear.id,
                session: { in: createdRows.map((s) => s.session) },
              },
              select: {
                session: true,
                subjects: {
                  select: {
                    subjectId: true,
                    teachers: {
                      select: {
                        teacher: {
                          select: {
                            id: true,
                            role: true,
                            isActive: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            });

            const sourceBySession = new Map(
              sourceSections.map((section) => [section.session, section]),
            );

            const subjectRowsToCreate: {
              sectionId: string;
              subjectId: string;
            }[] = [];
            const teacherIdsBySectionSubjectKey = new Map<string, string[]>();

            for (const target of createdRows) {
              const source = sourceBySession.get(target.session);
              if (!source || source.subjects.length === 0) continue;

              let teacherCount = 0;
              for (const subj of source.subjects) {
                subjectRowsToCreate.push({
                  sectionId: target.id,
                  subjectId: subj.subjectId,
                });

                const activeTeacherIds = [
                  ...new Set(
                    subj.teachers
                      .filter(
                        (entry) =>
                          entry.teacher.role === Role.Teacher &&
                          entry.teacher.isActive,
                      )
                      .map((entry) => entry.teacher.id),
                  ),
                ];

                if (activeTeacherIds.length > 0) {
                  teacherIdsBySectionSubjectKey.set(
                    `${target.id}|${subj.subjectId}`,
                    activeTeacherIds,
                  );
                  teacherCount += activeTeacherIds.length;
                }
              }

              copiedBySectionId.set(target.id, {
                subjects: source.subjects.length,
                teachers: teacherCount,
              });
            }

            if (subjectRowsToCreate.length > 0) {
              await tx.sectionSubject.createMany({
                data: subjectRowsToCreate,
                skipDuplicates: true,
              });

              if (teacherIdsBySectionSubjectKey.size > 0) {
                const createdSubjects = await tx.sectionSubject.findMany({
                  where: {
                    sectionId: { in: createdRows.map((s) => s.id) },
                  },
                  select: {
                    id: true,
                    sectionId: true,
                    subjectId: true,
                  },
                });

                const teacherRowsToCreate: {
                  sectionSubjectId: string;
                  teacherId: string;
                }[] = [];

                for (const row of createdSubjects) {
                  const teacherIds = teacherIdsBySectionSubjectKey.get(
                    `${row.sectionId}|${row.subjectId}`,
                  );
                  if (!teacherIds) continue;
                  for (const teacherId of teacherIds) {
                    teacherRowsToCreate.push({
                      sectionSubjectId: row.id,
                      teacherId,
                    });
                  }
                }

                if (teacherRowsToCreate.length > 0) {
                  await tx.sectionSubjectTeacher.createMany({
                    data: teacherRowsToCreate,
                    skipDuplicates: true,
                  });
                }
              }
            }
          }
        }

        const allCalendarDays = buildDateRangeDays(
          yearStartUtc,
          calendarEndUtc,
          holidayByKey,
        );

        const existingCalendarRows = await tx.academicCalendarDay.findMany({
          where: {
            date: { gte: yearStartUtc, lte: calendarEndUtc },
          },
          select: { date: true, type: true, label: true },
        });
        const existingByKey = new Map(
          existingCalendarRows.map((row) => [toDayKey(row.date), row]),
        );

        const toCreate: {
          date: Date;
          type: DayType;
          label: string | null;
        }[] = [];
        const updatesByBucket = new Map<
          string,
          { type: DayType; label: string | null; dates: Date[] }
        >();

        for (const day of allCalendarDays) {
          const existing = existingByKey.get(day.key);
          if (!existing) {
            toCreate.push(day);
            continue;
          }
          if (
            existing.type === day.type &&
            (existing.label ?? null) === day.label
          ) {
            continue;
          }
          const key = `${day.type}\0${day.label ?? ''}\0${
            day.label === null ? '0' : '1'
          }`;
          const bucket = updatesByBucket.get(key);
          if (bucket) {
            bucket.dates.push(day.date);
          } else {
            updatesByBucket.set(key, {
              type: day.type,
              label: day.label,
              dates: [day.date],
            });
          }
        }

        if (toCreate.length > 0) {
          await tx.academicCalendarDay.createMany({
            data: toCreate.map((day) => ({
              date: day.date,
              type: day.type,
              label: day.label,
            })),
            skipDuplicates: true,
          });
          created = toCreate.length;
        }

        if (updatesByBucket.size > 0) {
          await tx.$transaction(
            [...updatesByBucket.values()].map((bucket) =>
              tx.academicCalendarDay.updateMany({
                where: { date: { in: bucket.dates } },
                data: { type: bucket.type, label: bucket.label },
              }),
            ),
          );
        }

        const allSections = await tx.section.findMany({
          where: { academicYearId: academicYear.id },
          include: {
            class: { select: { name: true } },
            _count: {
              select: {
                subjects: true,
                timetableSlots: true,
              },
            },
          },
          orderBy: [{ class: { name: 'asc' } }, { name: 'asc' }],
        });

        const createdIdSet = new Set(createdRows.map((row) => row.id));
        const allSummaries: SetupSectionSummary[] = allSections.map((s) => {
          const copied = copiedBySectionId.get(s.id);
          return {
            id: s.id,
            name: s.name,
            session: s.session,
            className: s.class.name,
            stream: streamFromSession(s.session),
            subjectCount: s._count.subjects,
            slotCount: s._count.timetableSlots,
            ...(copied
              ? {
                  copiedSubjects: copied.subjects,
                  copiedTeachers: copied.teachers,
                }
              : {}),
          };
        });

        return {
          academicYear: {
            id: academicYear.id,
            label: academicYear.label,
            startDate: toDayKey(academicYear.startDate),
            endDate: toDayKey(academicYear.endDate),
            created: academicYearCreated,
          },
          calendar: {
            year: dto.year,
            created,
            existing: existingByKey.size,
            daysInYear,
            holidaysApplied: holidays,
          },
          createdSections: allSummaries.filter((s) => createdIdSet.has(s.id)),
          existingSections: allSummaries.filter((s) => !createdIdSet.has(s.id)),
          allSectionsForYear: allSummaries,
        };
      },
      { timeout: WRITE_TIMEOUT_MS },
    );

    await this.invalidateCaches();

    return txResult;
  }
}
