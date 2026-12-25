import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { TimetableRedisService } from '@/redis/redis.service';
import { TIMETABLE_CACHE_PREFIX } from '@/common/utils/cache-keys';
import { Prisma, Role, SecondLanguage, Stream, Week } from '@/generated/prisma';
import { SECTION_STREAM_PREFIX } from '@/common/utils/section-session.util';
import { CreatePeriodDto } from './dto/create-period.dto';
import { GetPeriodsQueryDto } from './dto/get-periods-query.dto';
import { PutSectionSlotsDto } from './dto/put-section-slots.dto';
import { UpdatePeriodDto } from './dto/update-period.dto';
import {
  EditorCombinationView,
  EditorSlotView,
  EditorSubjectView,
  PeriodView,
  SectionTimetableEditor,
} from './types/timetable-admin.types';

const HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

interface PeriodRow {
  id: string;
  stream: Stream;
  order: number;
  startTime: Date;
  endTime: Date;
  isBreak: boolean;
  label: string | null;
}

interface SectionSubjectRow {
  subjectId: string;
  subject: { name: string; hasPractical: boolean };
  teachers: {
    teacher: {
      id: string;
      role: Role;
      isActive: boolean;
      details: { name: string } | null;
    };
  }[];
}

interface NormalizedSlot {
  index: number;
  day: Week;
  periodId: string;
  subjectId: string;
  teacherId: string | null;
  combinationId: string | null;
  language: SecondLanguage | null;
  period: PeriodRow;
}

const orderConflictMessage = (order: number): string =>
  `order ${order} is already used; orders are unique across both streams (use 1-8 for Science and 11-18 for Commerce)`;

const isP2002 = (err: unknown): boolean =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

const isP2003 = (err: unknown): boolean =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003';

@Injectable()
export class TimetableAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: TimetableRedisService,
  ) {}

  private async invalidateTimetableCache(): Promise<void> {
    await this.redis.delPattern(TIMETABLE_CACHE_PREFIX);
  }

  /** `SCI-A` -> Science, `COM-B` -> Commerce. */
  private streamFromSession(session: string): Stream {
    const prefix = session.split('-')[0];
    const entry = (
      Object.entries(SECTION_STREAM_PREFIX) as [Stream, string][]
    ).find(([, value]) => value === prefix);

    if (!entry) {
      throw new BadRequestException(
        `Section session "${session}" does not start with a recognized stream prefix (SCI or COM)`,
      );
    }

    return entry[0];
  }

  private async resolveSection(sectionId: string) {
    const section = await this.prisma.section.findUnique({
      where: { id: sectionId },
      select: {
        id: true,
        name: true,
        session: true,
        class: { select: { name: true } },
      },
    });

    if (!section) {
      throw new NotFoundException(`Section ${sectionId} not found`);
    }

    return { ...section, stream: this.streamFromSession(section.session) };
  }

  /** `Period.startTime/endTime` are wall-clock `@db.Time` values. */
  private formatTime(date: Date): string {
    return date.toISOString().slice(11, 16);
  }

  /**
   * Anchors a wall-clock HH:MM at UTC midnight on 1970-01-01, matching how the
   * existing timetable reads render a `@db.Time` value. Never shift this to the
   * school timezone.
   */
  private timeToDate(time: string): Date {
    return new Date(`1970-01-01T${time}:00.000Z`);
  }

  private toPeriodView(period: PeriodRow): PeriodView {
    return {
      id: period.id,
      stream: period.stream,
      order: period.order,
      startTime: this.formatTime(period.startTime),
      endTime: this.formatTime(period.endTime),
      isBreak: period.isBreak,
      label: period.label,
    };
  }

  private assertTimeRange(startTime: string, endTime: string): void {
    if (!HH_MM_PATTERN.test(startTime)) {
      throw new BadRequestException(
        'startTime must be a valid HH:MM time (00:00-23:59)',
      );
    }

    if (!HH_MM_PATTERN.test(endTime)) {
      throw new BadRequestException(
        'endTime must be a valid HH:MM time (00:00-23:59)',
      );
    }

    if (startTime >= endTime) {
      throw new BadRequestException('startTime must be earlier than endTime');
    }
  }

  private periodsOverlap(
    aStart: Date,
    aEnd: Date,
    bStart: Date,
    bEnd: Date,
  ): boolean {
    return (
      aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime()
    );
  }

  private normalizeLabel(label: string | null | undefined): string | null {
    if (label === null || label === undefined) return null;
    const trimmed = label.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private async assertOrderAvailable(
    stream: Stream,
    order: number,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.prisma.period.findUnique({
      where: { order },
      select: { id: true, stream: true },
    });

    if (existing && existing.id !== excludeId && existing.stream === stream) {
      throw new ConflictException(orderConflictMessage(order));
    }
  }

  private async assertNoPeriodOverlap(
    stream: Stream,
    startTime: Date,
    endTime: Date,
    excludeId?: string,
  ): Promise<void> {
    const periods = await this.prisma.period.findMany({
      where: {
        stream,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: {
        id: true,
        order: true,
        startTime: true,
        endTime: true,
      },
    });

    const clash = periods.find((period) =>
      this.periodsOverlap(startTime, endTime, period.startTime, period.endTime),
    );

    if (clash) {
      throw new ConflictException(
        `Period ${this.formatTime(startTime)}-${this.formatTime(endTime)} overlaps existing period ${this.formatTime(clash.startTime)}-${this.formatTime(clash.endTime)} (order ${clash.order}) in ${stream}`,
      );
    }
  }

  async getPeriods(query: GetPeriodsQueryDto): Promise<PeriodView[]> {
    const periods = await this.prisma.period.findMany({
      where: query.stream ? { stream: query.stream } : {},
      orderBy: [{ stream: 'asc' }, { order: 'asc' }],
    });

    return periods.map((period) => this.toPeriodView(period));
  }

  async createPeriod(dto: CreatePeriodDto): Promise<PeriodView> {
    this.assertTimeRange(dto.startTime, dto.endTime);
    await this.assertOrderAvailable(dto.stream, dto.order);
    await this.assertNoPeriodOverlap(
      dto.stream,
      this.timeToDate(dto.startTime),
      this.timeToDate(dto.endTime),
    );

    try {
      const period = await this.prisma.period.create({
        data: {
          stream: dto.stream,
          order: dto.order,
          startTime: this.timeToDate(dto.startTime),
          endTime: this.timeToDate(dto.endTime),
          isBreak: dto.isBreak ?? false,
          label: this.normalizeLabel(dto.label),
        },
      });

      await this.invalidateTimetableCache();
      return this.toPeriodView(period);
    } catch (err) {
      if (isP2002(err)) {
        throw new ConflictException(orderConflictMessage(dto.order));
      }
      throw err;
    }
  }

  async updatePeriod(id: string, dto: UpdatePeriodDto): Promise<PeriodView> {
    const existing = await this.prisma.period.findUnique({ where: { id } });

    if (!existing) {
      throw new NotFoundException(`Period ${id} not found`);
    }

    const stream = dto.stream ?? existing.stream;
    const order = dto.order ?? existing.order;
    const startTime = dto.startTime ?? this.formatTime(existing.startTime);
    const endTime = dto.endTime ?? this.formatTime(existing.endTime);

    this.assertTimeRange(startTime, endTime);

    if (dto.stream !== undefined && dto.stream !== existing.stream) {
      const usedBySlots = await this.prisma.timetableSlot.count({
        where: { periodId: id },
      });

      if (usedBySlots > 0) {
        throw new ConflictException(
          `Period is used by ${usedBySlots} timetable slot(s); changing its stream is not allowed`,
        );
      }
    }

    // Changing a period to a break is not allowed if it already has slots,
    // because break periods cannot hold classes.
    if (dto.isBreak === true && !existing.isBreak) {
      const usedBySlots = await this.prisma.timetableSlot.count({
        where: { periodId: id },
      });

      if (usedBySlots > 0) {
        throw new ConflictException(
          `Period is used by ${usedBySlots} timetable slot(s) and cannot be changed to a break`,
        );
      }
    }

    // When both stream and order change together, the order check must use the
    // *new* stream (not existing.stream), otherwise we check uniqueness in the
    // wrong stream and the DB still throws P2002.
    if (order !== existing.order) {
      await this.assertOrderAvailable(stream, order, id);
    }

    if (
      stream !== existing.stream ||
      startTime !== this.formatTime(existing.startTime) ||
      endTime !== this.formatTime(existing.endTime)
    ) {
      await this.assertNoPeriodOverlap(
        stream,
        this.timeToDate(startTime),
        this.timeToDate(endTime),
        id,
      );
    }

    const data: {
      stream?: Stream;
      order?: number;
      startTime?: Date;
      endTime?: Date;
      isBreak?: boolean;
      label?: string | null;
    } = {};

    if (dto.stream !== undefined) data.stream = dto.stream;
    if (dto.order !== undefined) data.order = dto.order;
    if (dto.startTime !== undefined) {
      data.startTime = this.timeToDate(dto.startTime);
    }
    if (dto.endTime !== undefined) {
      data.endTime = this.timeToDate(dto.endTime);
    }
    if (dto.isBreak !== undefined) data.isBreak = dto.isBreak;
    if (dto.label !== undefined) data.label = this.normalizeLabel(dto.label);

    if (Object.keys(data).length === 0) {
      return this.toPeriodView(existing);
    }

    try {
      const updated = await this.prisma.period.update({
        where: { id },
        data,
      });
      await this.invalidateTimetableCache();
      return this.toPeriodView(updated);
    } catch (err) {
      if (isP2002(err)) {
        throw new ConflictException(orderConflictMessage(order));
      }
      throw err;
    }
  }

  async deletePeriod(id: string): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.period.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Period ${id} not found`);
    }

    const usedBySlots = await this.prisma.timetableSlot.count({
      where: { periodId: id },
    });

    if (usedBySlots > 0) {
      throw new ConflictException(
        `Period is used by ${usedBySlots} timetable slot(s) and cannot be deleted`,
      );
    }

    try {
      await this.prisma.period.delete({ where: { id } });
    } catch (err) {
      if (isP2003(err)) {
        throw new ConflictException(
          'Period is used by timetable slots and cannot be deleted',
        );
      }
      throw err;
    }
    await this.invalidateTimetableCache();
    return { deleted: true, id };
  }

  async getEditor(sectionId: string): Promise<SectionTimetableEditor> {
    const section = await this.resolveSection(sectionId);

    const [periods, slots, sectionSubjects, combinations] = await Promise.all([
      this.prisma.period.findMany({
        where: { stream: section.stream },
        orderBy: { order: 'asc' },
      }),
      this.prisma.timetableSlot.findMany({
        where: { sectionId },
        include: {
          subject: { select: { name: true } },
          teacher: { select: { details: { select: { name: true } } } },
          combination: { select: { code: true } },
        },
        orderBy: [{ day: 'asc' }, { period: { order: 'asc' } }],
      }),
      this.prisma.sectionSubject.findMany({
        where: { sectionId },
        select: {
          subjectId: true,
          subject: { select: { name: true, hasPractical: true } },
          teachers: {
            select: {
              teacher: {
                select: {
                  id: true,
                  details: { select: { name: true } },
                },
              },
            },
          },
        },
        orderBy: { subject: { name: 'asc' } },
      }),
      this.prisma.combination.findMany({
        where: { stream: section.stream },
        select: { id: true, code: true, name: true },
        orderBy: { code: 'asc' },
      }),
    ]);

    const editorSlots: EditorSlotView[] = slots.map((slot) => ({
      id: slot.id,
      day: slot.day,
      periodId: slot.periodId,
      subjectId: slot.subjectId,
      subjectName: slot.subject.name,
      teacherId: slot.teacherId,
      teacherName: slot.teacher?.details?.name ?? null,
      combinationId: slot.combinationId,
      combinationCode: slot.combination?.code ?? null,
      language: slot.language,
    }));

    const editorSubjects: EditorSubjectView[] = sectionSubjects.map((row) => ({
      subjectId: row.subjectId,
      name: row.subject.name,
      hasPractical: row.subject.hasPractical,
      teachers: row.teachers
        .map((assignment) => ({
          id: assignment.teacher.id,
          name: assignment.teacher.details?.name ?? null,
        }))
        .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')),
    }));

    const editorCombinations: EditorCombinationView[] = combinations;

    return {
      section: {
        id: section.id,
        name: section.name,
        session: section.session,
        className: section.class.name,
        stream: section.stream,
      },
      periods: periods.map((period) => this.toPeriodView(period)),
      slots: editorSlots,
      subjects: editorSubjects,
      combinations: editorCombinations,
    };
  }

  async replaceSlots(
    sectionId: string,
    dto: PutSectionSlotsDto,
  ): Promise<SectionTimetableEditor> {
    const section = await this.resolveSection(sectionId);

    if (dto.slots.length > 200) {
      throw new BadRequestException('slots must contain at most 200 entries');
    }

    const [periods, sectionSubjects, combinations] = await Promise.all([
      this.prisma.period.findMany({
        where: { stream: section.stream },
        orderBy: { order: 'asc' },
      }),
      this.prisma.sectionSubject.findMany({
        where: { sectionId },
        select: {
          subjectId: true,
          subject: { select: { name: true, hasPractical: true } },
          teachers: {
            select: {
              teacher: {
                select: {
                  id: true,
                  role: true,
                  isActive: true,
                  details: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.combination.findMany({
        where: { stream: section.stream },
        select: { id: true, code: true, name: true },
      }),
    ]);

    const periodsById = new Map(periods.map((period) => [period.id, period]));
    const sectionSubjectsBySubject = new Map(
      sectionSubjects.map((row) => [row.subjectId, row]),
    );
    const combinationsById = new Map(
      combinations.map((combination) => [combination.id, combination]),
    );

    const errors: string[] = [];

    for (let index = 0; index < dto.slots.length; index++) {
      const slot = dto.slots[index];
      const at = `slots[${index}]`;

      if (!Object.values(Week).includes(slot.day)) {
        errors.push(
          `${at}: day "${String(slot.day)}" is not a valid Week value`,
        );
      }

      const period = periodsById.get(slot.periodId);
      if (!period) {
        errors.push(
          `${at}: period "${slot.periodId}" does not exist in stream ${section.stream}`,
        );
      } else if (period.isBreak) {
        errors.push(
          `${at}: period "${slot.periodId}" is a break and cannot hold a class`,
        );
      }

      const sectionSubject = sectionSubjectsBySubject.get(slot.subjectId);
      if (!sectionSubject) {
        errors.push(
          `${at}: subject "${slot.subjectId}" is not assigned to section ${section.name}`,
        );
      }

      const teacherId = slot.teacherId ?? null;
      if (teacherId && sectionSubject) {
        const assignment = sectionSubject.teachers.find(
          (entry) => entry.teacher.id === teacherId,
        );

        if (!assignment) {
          errors.push(
            `${at}: teacher "${teacherId}" is not assigned to subject "${slot.subjectId}" in this section`,
          );
        } else if (assignment.teacher.role !== Role.Teacher) {
          errors.push(`${at}: user "${teacherId}" is not a Teacher`);
        } else if (!assignment.teacher.isActive) {
          errors.push(`${at}: teacher "${teacherId}" is deactivated`);
        }
      }

      const combinationId = slot.combinationId ?? null;
      if (combinationId && !combinationsById.has(combinationId)) {
        errors.push(
          `${at}: combination "${combinationId}" does not belong to stream ${section.stream}`,
        );
      }

      const language = slot.language ?? null;
      if (language && !Object.values(SecondLanguage).includes(language)) {
        errors.push(
          `${at}: language "${String(language)}" is not a valid SecondLanguage`,
        );
      }
    }

    if (errors.length > 0) {
      throw new BadRequestException(errors.join('; '));
    }

    // Validation passed, so every map lookup below is guaranteed to exist.
    const normalized: NormalizedSlot[] = dto.slots.map((slot, index) => {
      const period = periodsById.get(slot.periodId) as PeriodRow;
      const sectionSubject = sectionSubjectsBySubject.get(
        slot.subjectId,
      ) as SectionSubjectRow;
      const explicitTeacherId = slot.teacherId ?? null;
      const onlyTeacher =
        sectionSubject.teachers.length === 1
          ? sectionSubject.teachers[0].teacher
          : null;
      const teacherId =
        explicitTeacherId ??
        (onlyTeacher &&
        onlyTeacher.role === Role.Teacher &&
        onlyTeacher.isActive
          ? onlyTeacher.id
          : null);

      return {
        index,
        day: slot.day,
        periodId: slot.periodId,
        subjectId: slot.subjectId,
        teacherId,
        combinationId: slot.combinationId ?? null,
        language: slot.language ?? null,
        period,
      };
    });

    // Two slots in one (day, period) cell conflict when some student could
    // match both. A common slot conflicts with everything; two slots with
    // different combinations or languages can coexist.
    const cells = new Map<string, NormalizedSlot[]>();
    for (const slot of normalized) {
      const key = `${slot.day}|${slot.periodId}`;
      const group = cells.get(key) ?? [];
      group.push(slot);
      cells.set(key, group);
    }

    for (const group of cells.values()) {
      for (let a = 0; a < group.length; a++) {
        for (let b = a + 1; b < group.length; b++) {
          const left = group[a];
          const right = group[b];
          const combinationsOverlap =
            left.combinationId === null ||
            right.combinationId === null ||
            left.combinationId === right.combinationId;
          const languagesOverlap =
            left.language === null ||
            right.language === null ||
            left.language === right.language;

          if (combinationsOverlap && languagesOverlap) {
            throw new ConflictException(
              `slots[${left.index}] and slots[${right.index}] overlap in the same cell (${left.day}, period ${left.period.order})`,
            );
          }
        }
      }
    }

    // Within this payload, a teacher cannot hold two slots on the same day in
    // overlapping periods. This is separate from the cell check because two
    // combination-specific slots in one cell are allowed for different
    // teachers.
    const teacherDayGroups = new Map<string, NormalizedSlot[]>();
    for (const slot of normalized) {
      if (!slot.teacherId) continue;
      const key = `${slot.teacherId}|${slot.day}`;
      const group = teacherDayGroups.get(key) ?? [];
      group.push(slot);
      teacherDayGroups.set(key, group);
    }

    for (const group of teacherDayGroups.values()) {
      for (let a = 0; a < group.length; a++) {
        for (let b = a + 1; b < group.length; b++) {
          const left = group[a];
          const right = group[b];

          if (
            this.periodsOverlap(
              left.period.startTime,
              left.period.endTime,
              right.period.startTime,
              right.period.endTime,
            )
          ) {
            throw new ConflictException(
              `slots[${left.index}] and slots[${right.index}]: teacher "${left.teacherId}" is double-booked on ${left.day} in periods ${left.period.order} and ${right.period.order}`,
            );
          }
        }
      }
    }

    // Cross-section teacher clash. Time ranges are compared rather than
    // periodIds because Science and Commerce have separate period rows.
    // We must consider both explicit teacherId on the slot AND the effective
    // teacher from SectionSubjectTeacher (for slots with teacherId: null).
    // Otherwise a null-teacher slot in another section assigned to the same
    // teacher via SectionSubjectTeacher would escape detection.
    const teacherIds = [
      ...new Set(
        normalized
          .map((slot) => slot.teacherId)
          .filter((id): id is string => id !== null),
      ),
    ];

    if (teacherIds.length > 0) {
      const days = [...new Set(normalized.map((slot) => slot.day))];

      // Fetch ALL slots in other sections for these days (not just ones with
      // teacherId in teacherIds), because slots with teacherId: null may have
      // an effective teacher via SectionSubjectTeacher that conflicts.
      const otherSlots = await this.prisma.timetableSlot.findMany({
        where: {
          sectionId: { not: sectionId },
          day: { in: days },
        },
        select: {
          teacherId: true,
          day: true,
          sectionId: true,
          section: { select: { name: true } },
          subjectId: true,
          period: {
            select: { order: true, startTime: true, endTime: true },
          },
        },
      });

      // Fetch SectionSubjectTeacher assignments for the relevant sections and
      // subjects to resolve effective teachers for null-teacher slots.
      const otherSectionIds = [...new Set(otherSlots.map((s) => s.sectionId))];
      const otherSubjectIds = [...new Set(otherSlots.map((s) => s.subjectId))];

      const sectionSubjectTeachers =
        await this.prisma.sectionSubjectTeacher.findMany({
          where: {
            sectionSubject: {
              sectionId: { in: otherSectionIds },
              subjectId: { in: otherSubjectIds },
            },
          },
          select: {
            sectionSubject: { select: { sectionId: true, subjectId: true } },
            teacherId: true,
          },
        });

      // Build a map: sectionId -> subjectId -> teacherId (effective teacher)
      const effectiveTeacherBySectionSubject = new Map<
        string,
        Map<string, string>
      >();
      for (const assignment of sectionSubjectTeachers) {
        const sectionMap =
          effectiveTeacherBySectionSubject.get(
            assignment.sectionSubject.sectionId,
          ) ?? new Map<string, string>();
        sectionMap.set(
          assignment.sectionSubject.subjectId,
          assignment.teacherId,
        );
        effectiveTeacherBySectionSubject.set(
          assignment.sectionSubject.sectionId,
          sectionMap,
        );
      }

      // Helper to get effective teacher for a slot in another section
      const getEffectiveTeacher = (
        slot: (typeof otherSlots)[0],
      ): string | null => {
        if (slot.teacherId) return slot.teacherId;
        const sectionMap = effectiveTeacherBySectionSubject.get(slot.sectionId);
        if (sectionMap) return sectionMap.get(slot.subjectId) ?? null;
        return null;
      };

      for (const slot of normalized) {
        if (!slot.teacherId) continue;

        const clash = otherSlots.find((other) => {
          const effectiveTeacher = getEffectiveTeacher(other);
          return (
            effectiveTeacher === slot.teacherId &&
            other.day === slot.day &&
            this.periodsOverlap(
              slot.period.startTime,
              slot.period.endTime,
              other.period.startTime,
              other.period.endTime,
            )
          );
        });

        if (clash) {
          throw new ConflictException(
            `slots[${slot.index}]: teacher "${slot.teacherId}" is already scheduled in ${clash.section.name} on ${slot.day}, period ${clash.period.order} (${this.formatTime(clash.period.startTime)}-${this.formatTime(clash.period.endTime)})`,
          );
        }
      }
    }

    await this.prisma.$transaction(
      async (tx) => {
        await tx.timetableSlot.deleteMany({ where: { sectionId } });

        if (normalized.length > 0) {
          await tx.timetableSlot.createMany({
            data: normalized.map((slot) => ({
              sectionId,
              day: slot.day,
              periodId: slot.periodId,
              subjectId: slot.subjectId,
              teacherId: slot.teacherId,
              combinationId: slot.combinationId,
              language: slot.language,
            })),
          });
        }
      },
      { timeout: 30_000 },
    );

    await this.invalidateTimetableCache();

    return this.getEditor(sectionId);
  }
}
