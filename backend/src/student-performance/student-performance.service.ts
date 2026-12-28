import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { AttendanceRedisService } from '@/redis/redis.service';
import { studentPerformanceCacheKey } from '@/common/utils/cache-keys';
import { studentSubjectNames } from '@/common/utils/student-subjects.util';
import { toDayKey, zonedToday } from '@/common/utils/date.util';
import { resolveCurrentAcademicYearId } from '@/common/utils/academic-year.util';
import {
  StudentPerformance,
  StudentPerformanceAttentionItem,
  StudentPerformanceLastTest,
  StudentPerformanceMonthlyAttendance,
  StudentPerformanceResponse,
  StudentPerformanceRosterResponse,
  StudentPerformanceStatus,
  StudentPerformanceStatusLabel,
  StudentPerformanceSubjectComparison,
  StudentPerformanceTrendPoint,
} from './types/student-performance.type';

const ATTENDANCE_REQUIRED_PERCENTAGE = 75;
const ATTENDANCE_WATCH_PERCENTAGE = 85;
const SUBJECT_GAP_POINTS = 5;
const TEST_DROP_POINTS = 10;
const CACHE_TTL_SECONDS = 300;
const LOW_AVERAGE_PERCENTAGE = 40;

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const round2 = (value: number): number => Number(value.toFixed(2));

const formatPaise = (paise: number): string =>
  (paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

type AttendanceBucket = {
  present: number;
  absent: number;
  late: number;
};

const emptyBucket = (): AttendanceBucket => ({
  present: 0,
  absent: 0,
  late: 0,
});

@Injectable()
export class StudentPerformanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: AttendanceRedisService,
    private readonly logger: LoggerService,
  ) {}

  async getStudentPerformanceRoster(): Promise<StudentPerformanceRosterResponse> {
    this.logger.log('[student-performance-roster]');

    const currentYearId = await resolveCurrentAcademicYearId(this.prisma);
    const users = currentYearId
      ? await this.prisma.user.findMany({
          where: {
            role: 'Student',
            isActive: true,
            section: { academicYearId: currentYearId },
          },
          relationLoadStrategy: 'join',
          orderBy: { details: { name: 'asc' } },
          select: {
            id: true,
            details: { select: { name: true } },
            auth: { select: { authId: true } },
            section: {
              select: {
                id: true,
                name: true,
                class: { select: { name: true } },
                academicYear: { select: { label: true } },
              },
            },
          },
        })
      : [];

    const sections = new Map<
      string,
      StudentPerformanceRosterResponse['sections'][number]
    >();
    const students: StudentPerformanceRosterResponse['students'] = [];

    for (const user of users) {
      if (!user.auth) continue;

      const section = user.section;
      if (section && !sections.has(section.id)) {
        sections.set(section.id, {
          id: section.id,
          name: section.name,
          className: section.class.name,
          academicYearLabel: section.academicYear.label,
        });
      }

      students.push({
        id: user.id,
        authId: user.auth.authId,
        name: user.details?.name ?? 'Student',
        sectionId: section?.id ?? null,
        sectionName: section?.name ?? null,
        className: section?.class.name ?? null,
        academicYearLabel: section?.academicYear.label ?? null,
      });
    }

    return {
      sections: [...sections.values()].sort(
        (a, b) =>
          a.academicYearLabel.localeCompare(b.academicYearLabel) ||
          a.name.localeCompare(b.name),
      ),
      students,
    };
  }

  async getStudentPerformance(
    authId: string,
  ): Promise<StudentPerformanceResponse> {
    this.logger.log('[student-performance]');

    const cacheKey = studentPerformanceCacheKey(authId);
    const cached = await this.redis.get<StudentPerformance>(cacheKey);
    if (cached) {
      return { source: 'redis', data: cached };
    }

    const submittedId = authId.trim();
    const auth = await this.prisma.auth.findFirst({
      where: { authId: { equals: submittedId, mode: 'insensitive' } },
      relationLoadStrategy: 'join',
      select: {
        authId: true,
        user: {
          select: {
            id: true,
            role: true,
            isActive: true,
            language: true,
            details: { select: { name: true, profilePic: true } },
            combination: {
              select: {
                id: true,
                code: true,
                idCode: true,
                name: true,
                stream: true,
              },
            },
            section: {
              select: {
                id: true,
                name: true,
                classId: true,
                academicYearId: true,
                class: { select: { id: true, name: true } },
                academicYear: {
                  select: {
                    id: true,
                    label: true,
                    startDate: true,
                    endDate: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!auth || auth.user.role !== 'Student') {
      throw new NotFoundException('Student not found');
    }

    const user = auth.user;
    const section = user.section;
    const today = zonedToday();

    const [attendanceRows, assessments, roster, invoices] = await Promise.all([
      section
        ? this.prisma.attendance.findMany({
            where: {
              studentId: user.id,
              date: {
                gte: section.academicYear.startDate,
                lte:
                  section.academicYear.endDate < today
                    ? section.academicYear.endDate
                    : today,
              },
              status: { not: 'NotMarked' },
            },
            select: { date: true, status: true },
            orderBy: { date: 'asc' },
          })
        : Promise.resolve([]),
      section
        ? this.prisma.assessment.findMany({
            where: { sectionId: section.id },
            relationLoadStrategy: 'join',
            select: {
              id: true,
              name: true,
              category: true,
              subjectId: true,
              maxMarks: true,
              date: true,
              createdAt: true,
              subject: { select: { id: true, name: true } },
              marks: { select: { studentId: true, marksObtained: true } },
            },
          })
        : Promise.resolve([]),
      section
        ? this.prisma.user.findMany({
            where: {
              sectionId: section.id,
              role: 'Student',
              isActive: true,
            },
            select: { id: true },
          })
        : Promise.resolve([]),
      this.prisma.invoice.findMany({
        where: { studentId: user.id },
        select: {
          totalAmount: true,
          paidAmount: true,
          dueDate: true,
        },
      }),
    ]);

    const attendance = this.buildAttendance(
      attendanceRows,
      section?.academicYear.startDate ?? null,
      section?.academicYear.endDate ?? null,
      today,
    );

    // Only the student's own six subjects belong on their performance page.
    // A section hosts multiple combinations and second languages, so using
    // every assessment in the section showed e.g. Computer Science marks to a
    // PCMB student instead of their language.
    const allowedSubjects = studentSubjectNames(
      user.combination?.code ?? user.combination?.idCode,
      user.language,
    );
    const studentAssessments = allowedSubjects
      ? assessments.filter((assessment) =>
          allowedSubjects.has(assessment.subject.name),
        )
      : assessments;

    const marks = this.buildMarks(
      user.id,
      section !== null,
      studentAssessments,
      roster,
      assessments,
    );

    const fees = this.buildFees(invoices, today);

    const attention = this.buildAttention(attendance, marks, fees);

    const hasCritical = attention.some((item) => item.severity === 'critical');
    const status: StudentPerformanceStatus = hasCritical
      ? 'NEEDS_HELP'
      : attention.length > 0
        ? 'WATCH'
        : 'ON_TRACK';
    const statusLabel: StudentPerformanceStatusLabel =
      status === 'NEEDS_HELP'
        ? 'Needs help'
        : status === 'WATCH'
          ? 'Watch'
          : 'On track';

    const data: StudentPerformance = {
      student: {
        id: user.id,
        authId: auth.authId,
        name: user.details?.name ?? 'Student',
        profilePic: user.details?.profilePic ?? null,
        isActive: user.isActive,
        language: user.language,
        section: section
          ? {
              id: section.id,
              name: section.name,
              classId: section.classId,
              className: section.class.name,
              academicYearId: section.academicYearId,
              academicYearLabel: section.academicYear.label,
            }
          : null,
        combination: user.combination
          ? {
              id: user.combination.id,
              code: user.combination.code,
              name: user.combination.name,
              stream: user.combination.stream,
            }
          : null,
      },
      attendance,
      marks,
      fees,
      status,
      statusLabel,
      attention,
    };

    await this.redis.set(cacheKey, data, CACHE_TTL_SECONDS);

    return { source: 'db', data };
  }

  private buildAttendance(
    rows: Array<{ date: Date; status: string }>,
    academicYearStart: Date | null,
    academicYearEnd: Date | null,
    today: Date,
  ): StudentPerformance['attendance'] {
    const total = emptyBucket();
    const byMonth = new Map<string, AttendanceBucket>();

    for (const row of rows) {
      if (row.status === 'NotMarked') continue;

      const bucket =
        byMonth.get(row.date.toISOString().slice(0, 7)) ?? emptyBucket();
      if (row.status === 'Present') {
        total.present++;
        bucket.present++;
      } else if (row.status === 'Late') {
        total.late++;
        bucket.late++;
      } else if (row.status === 'Absent') {
        total.absent++;
        bucket.absent++;
      } else {
        continue;
      }
      byMonth.set(row.date.toISOString().slice(0, 7), bucket);
    }

    const monthly: StudentPerformanceMonthlyAttendance[] = [];

    if (academicYearStart && academicYearEnd) {
      const windowEnd = academicYearEnd < today ? academicYearEnd : today;

      if (windowEnd >= academicYearStart) {
        let year = academicYearStart.getUTCFullYear();
        let month = academicYearStart.getUTCMonth();
        const endYear = windowEnd.getUTCFullYear();
        const endMonth = windowEnd.getUTCMonth();

        while (year < endYear || (year === endYear && month <= endMonth)) {
          const key = `${year}-${String(month + 1).padStart(2, '0')}`;
          const bucket = byMonth.get(key) ?? emptyBucket();
          const marked = bucket.present + bucket.absent + bucket.late;
          const attended = bucket.present + bucket.late;
          const percentage = marked > 0 ? round2((attended / marked) * 100) : 0;

          monthly.push({
            month: key,
            label: MONTH_LABELS[month],
            present: bucket.present,
            absent: bucket.absent,
            late: bucket.late,
            marked,
            percentage,
            belowRequired:
              marked > 0 && percentage < ATTENDANCE_REQUIRED_PERCENTAGE,
          });

          month++;
          if (month === 12) {
            month = 0;
            year++;
          }
        }
      }
    }

    const marked = total.present + total.absent + total.late;
    const attended = total.present + total.late;
    const percentage = marked > 0 ? round2((attended / marked) * 100) : 0;

    return {
      requiredPercentage: ATTENDANCE_REQUIRED_PERCENTAGE,
      percentage,
      present: total.present,
      absent: total.absent,
      late: total.late,
      marked,
      monthly,
    };
  }

  private buildMarks(
    studentId: string,
    hasSection: boolean,
    assessments: Array<{
      id: string;
      name: string;
      category: StudentPerformanceTrendPoint['category'];
      subjectId: string;
      maxMarks: number;
      date: Date | null;
      createdAt: Date;
      subject: { id: string; name: string };
      marks: Array<{ studentId: string; marksObtained: number }>;
    }>,
    roster: Array<{ id: string }>,
    rankAssessments: Array<{
      marks: Array<{ studentId: string; marksObtained: number }>;
    }> = assessments,
  ): StudentPerformance['marks'] {
    const sortedAssessments = [...assessments].sort((a, b) => {
      const aTime = (a.date ?? a.createdAt).getTime();
      const bTime = (b.date ?? b.createdAt).getTime();
      if (aTime !== bTime) return aTime - bTime;
      return a.id.localeCompare(b.id);
    });

    let obtainedTotal = 0;
    let maxTotal = 0;
    const trendRaw: Array<{
      assessment: (typeof sortedAssessments)[number];
      marksObtained: number;
      percentageRaw: number;
    }> = [];

    for (const assessment of sortedAssessments) {
      const mark = assessment.marks.find((m) => m.studentId === studentId);
      if (!mark) continue;

      const percentageRaw =
        assessment.maxMarks > 0
          ? (mark.marksObtained / assessment.maxMarks) * 100
          : 0;

      obtainedTotal += mark.marksObtained;
      maxTotal += assessment.maxMarks;
      trendRaw.push({
        assessment,
        marksObtained: mark.marksObtained,
        percentageRaw,
      });
    }

    const averagePercentage =
      maxTotal > 0 ? round2((obtainedTotal / maxTotal) * 100) : 0;

    const trend: StudentPerformanceTrendPoint[] = trendRaw.map((entry) => ({
      assessmentId: entry.assessment.id,
      assessmentName: entry.assessment.name,
      subjectId: entry.assessment.subjectId,
      subjectName: entry.assessment.subject.name,
      category: entry.assessment.category,
      date: entry.assessment.date ? toDayKey(entry.assessment.date) : null,
      marksObtained: entry.marksObtained,
      maxMarks: entry.assessment.maxMarks,
      percentage: round2(entry.percentageRaw),
    }));

    let lastTest: StudentPerformanceLastTest | null = null;
    if (trendRaw.length > 0) {
      const lastIndex = trendRaw.length - 1;
      const last = trendRaw[lastIndex];
      const previous = lastIndex > 0 ? trendRaw[lastIndex - 1] : null;

      lastTest = {
        ...trend[lastIndex],
        delta: previous
          ? round2(last.percentageRaw - previous.percentageRaw)
          : null,
      };
    }

    const subjectData = new Map<
      string,
      {
        name: string;
        students: Map<string, { obtained: number; max: number }>;
      }
    >();
    const rankTotals = new Map<string, number>();

    // Rank must span every assessment in the section, not just the subjects
    // this student takes. Filtering the rank pool to one student's subjects
    // would count a PCMB peer's missing Computer Science (or a Hindi peer's
    // missing Kannada) as zero and silently promote them on the leaderboard.
    for (const assessment of rankAssessments) {
      for (const mark of assessment.marks) {
        rankTotals.set(
          mark.studentId,
          (rankTotals.get(mark.studentId) ?? 0) + mark.marksObtained,
        );
      }
    }

    for (const assessment of assessments) {
      if (assessment.marks.length === 0) continue;

      for (const mark of assessment.marks) {
        let subject = subjectData.get(assessment.subjectId);
        if (!subject) {
          subject = { name: assessment.subject.name, students: new Map() };
          subjectData.set(assessment.subjectId, subject);
        }

        const existing = subject.students.get(mark.studentId) ?? {
          obtained: 0,
          max: 0,
        };
        existing.obtained += mark.marksObtained;
        existing.max += assessment.maxMarks;
        subject.students.set(mark.studentId, existing);
      }
    }

    const subjects: StudentPerformanceSubjectComparison[] = [
      ...subjectData.entries(),
    ]
      .map(([subjectId, subject]) => {
        const studentTotals = subject.students.get(studentId) ?? null;
        const studentRaw =
          studentTotals && studentTotals.max > 0
            ? (studentTotals.obtained / studentTotals.max) * 100
            : studentTotals
              ? 0
              : null;

        const peerPercentages = [...subject.students.values()].map((entry) =>
          entry.max > 0 ? (entry.obtained / entry.max) * 100 : 0,
        );
        const classAverageRaw =
          peerPercentages.length > 0
            ? peerPercentages.reduce((sum, value) => sum + value, 0) /
              peerPercentages.length
            : null;

        return {
          subjectId,
          subjectName: subject.name,
          studentPercentage: studentRaw === null ? null : round2(studentRaw),
          classAveragePercentage:
            classAverageRaw === null ? null : round2(classAverageRaw),
          delta:
            studentRaw !== null && classAverageRaw !== null
              ? round2(studentRaw - classAverageRaw)
              : null,
        };
      })
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));

    const rankPool = new Set(roster.map((r) => r.id));
    rankPool.add(studentId);
    const sortedPool = [...rankPool]
      .map((id) => ({
        id,
        totalMarks: round2(rankTotals.get(id) ?? 0),
      }))
      .sort((a, b) => b.totalMarks - a.totalMarks);

    let rank = 1;
    let previousTotal: number | null = null;
    let studentRank: number | null = null;
    sortedPool.forEach((entry, index) => {
      if (previousTotal === null || entry.totalMarks !== previousTotal) {
        rank = index + 1;
        previousTotal = entry.totalMarks;
      }
      if (entry.id === studentId) studentRank = rank;
    });

    return {
      averagePercentage,
      gradedCount: trendRaw.length,
      lastTest,
      subjects,
      trend,
      sectionRank: hasSection
        ? {
            rank: studentRank ?? sortedPool.length,
            totalStudents: sortedPool.length,
            totalMarks: round2(rankTotals.get(studentId) ?? 0),
          }
        : { rank: null, totalStudents: 0, totalMarks: 0 },
    };
  }

  private buildFees(
    invoices: Array<{ totalAmount: number; paidAmount: number; dueDate: Date }>,
    today: Date,
  ): StudentPerformance['fees'] {
    const totalAmount = invoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
    const paidAmount = invoices.reduce((sum, inv) => sum + inv.paidAmount, 0);
    const dueAmount = Math.max(0, totalAmount - paidAmount);

    const status: StudentPerformance['fees']['status'] =
      invoices.length === 0
        ? 'NoInvoices'
        : dueAmount === 0
          ? 'Paid'
          : paidAmount > 0
            ? 'Partial'
            : 'Pending';

    const unpaid = invoices
      .filter((inv) => inv.totalAmount - inv.paidAmount > 0)
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
    const nextDue = unpaid[0]?.dueDate ?? null;
    const nextDueDate = nextDue ? toDayKey(nextDue) : null;

    return {
      totalAmount,
      paidAmount,
      dueAmount,
      status,
      invoiceCount: invoices.length,
      pendingInvoiceCount: unpaid.length,
      nextDueDate,
      overdue: nextDueDate !== null && nextDueDate < toDayKey(today),
    };
  }

  private buildAttention(
    attendance: StudentPerformance['attendance'],
    marks: StudentPerformance['marks'],
    fees: StudentPerformance['fees'],
  ): StudentPerformanceAttentionItem[] {
    const attention: StudentPerformanceAttentionItem[] = [];

    if (attendance.marked > 0) {
      if (attendance.percentage < ATTENDANCE_REQUIRED_PERCENTAGE) {
        attention.push({
          type: 'attendance',
          severity: 'critical',
          title: `Attendance below ${ATTENDANCE_REQUIRED_PERCENTAGE}%`,
          message: `Attendance is ${attendance.percentage}%, below the ${ATTENDANCE_REQUIRED_PERCENTAGE}% requirement.`,
        });
      } else if (attendance.percentage < ATTENDANCE_WATCH_PERCENTAGE) {
        attention.push({
          type: 'attendance',
          severity: 'warning',
          title: 'Attendance is close to the limit',
          message: `Attendance is ${attendance.percentage}%; keep it above ${ATTENDANCE_WATCH_PERCENTAGE}% for a comfortable margin.`,
        });
      }
    }

    if (
      attendance.marked > 0 &&
      attendance.percentage >= ATTENDANCE_REQUIRED_PERCENTAGE
    ) {
      const lowMonths = attendance.monthly.filter(
        (month) => month.belowRequired,
      );
      const latest = lowMonths[lowMonths.length - 1];
      if (latest) {
        attention.push({
          type: 'attendance',
          severity: 'warning',
          title: `Low attendance in ${latest.label}`,
          message: `${latest.label} attendance was ${latest.percentage}% (below the ${ATTENDANCE_REQUIRED_PERCENTAGE}% requirement).`,
        });
      }
    }

    if (marks.gradedCount === 0) {
      attention.push({
        type: 'marks',
        severity: 'warning',
        title: 'No marks recorded yet',
        message: 'No assessment marks have been entered for this student.',
      });
    } else {
      if (marks.averagePercentage < LOW_AVERAGE_PERCENTAGE) {
        attention.push({
          type: 'marks',
          severity: 'critical',
          title: 'Low marks average',
          message: `Average marks are ${marks.averagePercentage}%, below ${LOW_AVERAGE_PERCENTAGE}%.`,
        });
      }

      for (const subject of marks.subjects) {
        if (
          subject.delta === null ||
          subject.delta > -SUBJECT_GAP_POINTS ||
          subject.studentPercentage === null ||
          subject.classAveragePercentage === null
        ) {
          continue;
        }

        attention.push({
          type: 'marks',
          severity:
            subject.studentPercentage < LOW_AVERAGE_PERCENTAGE &&
            subject.delta <= -TEST_DROP_POINTS
              ? 'critical'
              : 'warning',
          title: `Below class average in ${subject.subjectName}`,
          message: `${subject.subjectName}: ${subject.studentPercentage}% vs class average ${subject.classAveragePercentage}% (${subject.delta} points).`,
          subjectId: subject.subjectId,
        });
      }

      if (
        marks.lastTest &&
        marks.lastTest.delta !== null &&
        marks.lastTest.delta <= -TEST_DROP_POINTS
      ) {
        attention.push({
          type: 'marks',
          severity: 'warning',
          title: 'Last test dropped',
          message: `${marks.lastTest.assessmentName} (${marks.lastTest.subjectName}) fell ${Math.abs(marks.lastTest.delta)} points from the previous test.`,
        });
      }
    }

    if (fees.dueAmount > 0) {
      const amount = formatPaise(fees.dueAmount);
      const dueSuffix = fees.nextDueDate ? ` (due ${fees.nextDueDate})` : '';
      attention.push({
        type: 'fees',
        severity: fees.overdue ? 'critical' : 'warning',
        title: fees.overdue ? 'Fees overdue' : 'Fees pending',
        message: `₹${amount} in fees is ${fees.overdue ? 'overdue' : 'pending'}${dueSuffix}.`,
      });
    }

    return attention;
  }
}
