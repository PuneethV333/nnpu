import { NotFoundException } from '@nestjs/common';
import { StudentPerformanceService } from './student-performance.service';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { AttendanceRedisService } from '@/redis/redis.service';
import { studentPerformanceCacheKey } from '@/common/utils/cache-keys';
import type { StudentPerformance } from './types/student-performance.type';

const SECTION = {
  id: 'section-1',
  name: '1-SCI-A',
  classId: 'class-1',
  academicYearId: 'ay-1',
  class: { id: 'class-1', name: '1' },
  academicYear: {
    id: 'ay-1',
    label: '2026-27',
    startDate: new Date('2026-06-01'),
    endDate: new Date('2027-03-31'),
  },
};

const STUDENT = {
  id: 'student-1',
  role: 'Student',
  isActive: true,
  language: 'Kannada',
  details: { name: 'Ananya Rao', profilePic: 'https://img.test/a.jpg' },
  combination: {
    id: 'combo-1',
    code: 'PCMB',
    name: 'Physics, Chemistry, Maths, Biology',
    stream: 'Science',
  },
  section: SECTION,
};

const AUTH = {
  authId: 'nnpu1SB26KA018',
  user: STUDENT,
};

type MockPrisma = {
  auth: { findFirst: jest.Mock };
  attendance: { findMany: jest.Mock };
  assessment: { findMany: jest.Mock };
  user: { findMany: jest.Mock };
  invoice: { findMany: jest.Mock };
};

type MockRedis = {
  get: jest.Mock;
  set: jest.Mock;
};

describe('StudentPerformanceService', () => {
  let service: StudentPerformanceService;
  let prisma: MockPrisma;
  let redis: MockRedis;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-25T06:00:00.000Z'));

    prisma = {
      auth: { findFirst: jest.fn().mockResolvedValue(AUTH) },
      attendance: { findMany: jest.fn().mockResolvedValue([]) },
      assessment: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'student-1' }]) },
      invoice: { findMany: jest.fn().mockResolvedValue([]) },
    };
    redis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    };

    service = new StudentPerformanceService(
      prisma as unknown as PrismaService,
      redis as unknown as AttendanceRedisService,
      {
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      } as unknown as LoggerService,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('returns a cached payload without touching the database', async () => {
    const cached: StudentPerformance = {
      student: {
        id: 'student-1',
        authId: 'nnpu1SB26KA018',
        name: 'Ananya Rao',
        profilePic: null,
        isActive: true,
        language: 'Kannada',
        section: null,
        combination: null,
      },
      attendance: {
        requiredPercentage: 75,
        percentage: 0,
        present: 0,
        absent: 0,
        late: 0,
        marked: 0,
        monthly: [],
      },
      marks: {
        averagePercentage: 0,
        gradedCount: 0,
        lastTest: null,
        subjects: [],
        trend: [],
        sectionRank: { rank: null, totalStudents: 0, totalMarks: 0 },
      },
      fees: {
        totalAmount: 0,
        paidAmount: 0,
        dueAmount: 0,
        status: 'NoInvoices',
        invoiceCount: 0,
        pendingInvoiceCount: 0,
        nextDueDate: null,
        overdue: false,
      },
      status: 'ON_TRACK',
      statusLabel: 'On track',
      attention: [],
    };
    redis.get.mockResolvedValue(cached);

    const result = await service.getStudentPerformance('  NNPU1SB26KA018  ');

    expect(redis.get).toHaveBeenCalledWith(
      studentPerformanceCacheKey('nnpu1SB26KA018'),
    );
    expect(result).toEqual({ source: 'redis', data: cached });
    expect(prisma.auth.findFirst).not.toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('throws NotFound for an unknown auth id', async () => {
    prisma.auth.findFirst.mockResolvedValue(null);

    await expect(
      service.getStudentPerformance('nnpu1SB26KA999'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(redis.set).not.toHaveBeenCalled();
  });

  it('throws NotFound when the auth id belongs to a non-student', async () => {
    prisma.auth.findFirst.mockResolvedValue({
      authId: 'nnpuT26A001',
      user: { ...STUDENT, role: 'Teacher' },
    });

    await expect(
      service.getStudentPerformance('nnpuT26A001'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('aggregates profile, attendance, marks, rank, fees and attention in one response', async () => {
    prisma.attendance.findMany.mockResolvedValue([
      { date: new Date('2026-06-02'), status: 'Present' },
      { date: new Date('2026-06-03'), status: 'Late' },
      { date: new Date('2026-06-04'), status: 'Absent' },
      { date: new Date('2026-06-05'), status: 'Present' },
      { date: new Date('2026-07-02'), status: 'Present' },
      { date: new Date('2026-07-03'), status: 'Present' },
      { date: new Date('2026-07-04'), status: 'Late' },
      { date: new Date('2026-07-05'), status: 'Absent' },
      { date: new Date('2026-08-02'), status: 'Present' },
      { date: new Date('2026-08-03'), status: 'Present' },
      { date: new Date('2026-08-04'), status: 'Present' },
      { date: new Date('2026-08-05'), status: 'Present' },
    ]);

    prisma.assessment.findMany.mockResolvedValue([
      {
        id: 'a1',
        name: 'Unit Test 1',
        category: 'UnitTest',
        subjectId: 'sub-math',
        maxMarks: 25,
        date: new Date('2026-07-10'),
        createdAt: new Date('2026-07-01'),
        subject: { id: 'sub-math', name: 'Mathematics' },
        marks: [
          { studentId: 'student-1', marksObtained: 20 },
          { studentId: 'peer-1', marksObtained: 15 },
          { studentId: 'peer-2', marksObtained: 10 },
        ],
      },
      {
        id: 'a2',
        name: 'Unit Test 2',
        category: 'UnitTest',
        subjectId: 'sub-math',
        maxMarks: 25,
        date: new Date('2026-08-10'),
        createdAt: new Date('2026-08-01'),
        subject: { id: 'sub-math', name: 'Mathematics' },
        marks: [
          { studentId: 'student-1', marksObtained: 15 },
          { studentId: 'peer-1', marksObtained: 20 },
          { studentId: 'peer-2', marksObtained: 20 },
        ],
      },
      {
        id: 'a3',
        name: 'Mid Term',
        category: 'MidTerm',
        subjectId: 'sub-phys',
        maxMarks: 50,
        date: new Date('2026-09-10'),
        createdAt: new Date('2026-09-01'),
        subject: { id: 'sub-phys', name: 'Physics' },
        marks: [
          { studentId: 'student-1', marksObtained: 40 },
          { studentId: 'peer-1', marksObtained: 30 },
          { studentId: 'peer-2', marksObtained: 20 },
        ],
      },
      {
        id: 'a4',
        name: 'Unit Test 3',
        category: 'UnitTest',
        subjectId: 'sub-chem',
        maxMarks: 20,
        date: new Date('2026-10-10'),
        createdAt: new Date('2026-10-01'),
        subject: { id: 'sub-chem', name: 'Chemistry' },
        marks: [
          { studentId: 'student-1', marksObtained: 10 },
          { studentId: 'peer-1', marksObtained: 15 },
        ],
      },
      {
        id: 'a5',
        name: 'Biology Test',
        category: 'Internal',
        subjectId: 'sub-bio',
        maxMarks: 20,
        date: new Date('2026-10-20'),
        createdAt: new Date('2026-10-11'),
        subject: { id: 'sub-bio', name: 'Biology' },
        marks: [],
      },
    ]);

    prisma.user.findMany.mockResolvedValue([
      { id: 'student-1' },
      { id: 'peer-1' },
      { id: 'peer-2' },
      { id: 'peer-3' },
    ]);

    prisma.invoice.findMany.mockResolvedValue([
      {
        totalAmount: 50000,
        paidAmount: 30000,
        dueDate: new Date('2026-11-01'),
      },
      {
        totalAmount: 10000,
        paidAmount: 10000,
        dueDate: new Date('2026-12-01'),
      },
    ]);

    const result = await service.getStudentPerformance('NNPU1SB26KA018');

    expect(prisma.auth.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { authId: { equals: 'NNPU1SB26KA018', mode: 'insensitive' } },
      }),
    );
    expect(result.source).toBe('db');
    expect(result.data.student).toEqual({
      id: 'student-1',
      authId: 'nnpu1SB26KA018',
      name: 'Ananya Rao',
      profilePic: 'https://img.test/a.jpg',
      isActive: true,
      language: 'Kannada',
      section: {
        id: 'section-1',
        name: '1-SCI-A',
        classId: 'class-1',
        className: '1',
        academicYearId: 'ay-1',
        academicYearLabel: '2026-27',
      },
      combination: {
        id: 'combo-1',
        code: 'PCMB',
        name: 'Physics, Chemistry, Maths, Biology',
        stream: 'Science',
      },
    });

    expect(result.data.attendance).toMatchObject({
      requiredPercentage: 75,
      percentage: 83.33,
      present: 8,
      absent: 2,
      late: 2,
      marked: 12,
    });
    expect(result.data.attendance.monthly.map((m) => m.label)).toEqual([
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]);
    expect(result.data.attendance.monthly[0]).toMatchObject({
      month: '2026-06',
      percentage: 75,
      belowRequired: false,
    });
    expect(result.data.attendance.monthly[1]).toMatchObject({
      month: '2026-07',
      percentage: 75,
      belowRequired: false,
    });
    expect(result.data.attendance.monthly[2].percentage).toBe(100);
    expect(result.data.attendance.monthly[3]).toMatchObject({
      month: '2026-09',
      marked: 0,
      percentage: 0,
      belowRequired: false,
    });

    expect(result.data.marks.averagePercentage).toBe(70.83);
    expect(result.data.marks.gradedCount).toBe(4);
    expect(result.data.marks.trend.map((t) => t.percentage)).toEqual([
      80, 60, 80, 50,
    ]);
    expect(result.data.marks.lastTest).toMatchObject({
      assessmentId: 'a4',
      assessmentName: 'Unit Test 3',
      subjectName: 'Chemistry',
      marksObtained: 10,
      maxMarks: 20,
      percentage: 50,
      delta: -30,
    });
    expect(result.data.marks.subjects).toEqual([
      {
        subjectId: 'sub-chem',
        subjectName: 'Chemistry',
        studentPercentage: 50,
        classAveragePercentage: 62.5,
        delta: -12.5,
      },
      {
        subjectId: 'sub-math',
        subjectName: 'Mathematics',
        studentPercentage: 70,
        classAveragePercentage: 66.67,
        delta: 3.33,
      },
      {
        subjectId: 'sub-phys',
        subjectName: 'Physics',
        studentPercentage: 80,
        classAveragePercentage: 60,
        delta: 20,
      },
    ]);
    expect(result.data.marks.sectionRank).toEqual({
      rank: 1,
      totalStudents: 4,
      totalMarks: 85,
    });

    expect(result.data.fees).toEqual({
      totalAmount: 60000,
      paidAmount: 40000,
      dueAmount: 20000,
      status: 'Partial',
      invoiceCount: 2,
      pendingInvoiceCount: 1,
      nextDueDate: '2026-11-01',
      overdue: true,
    });

    expect(result.data.attention.map((item) => item.title)).toEqual([
      'Attendance is close to the limit',
      'Below class average in Chemistry',
      'Last test dropped',
      'Fees overdue',
    ]);
    expect(result.data.status).toBe('NEEDS_HELP');
    expect(result.data.statusLabel).toBe('Needs help');

    expect(redis.set).toHaveBeenCalledWith(
      studentPerformanceCacheKey('nnpu1SB26KA018'),
      result.data,
      300,
    );
  });

  it("shows only the student's own subjects but ranks against the whole section", async () => {
    prisma.assessment.findMany.mockResolvedValue([
      {
        id: 'a-phys',
        name: 'Unit Test 1',
        category: 'UnitTest',
        subjectId: 'sub-phys',
        maxMarks: 25,
        date: new Date('2026-07-10'),
        createdAt: new Date('2026-07-01'),
        subject: { id: 'sub-phys', name: 'Physics' },
        marks: [
          { studentId: 'student-1', marksObtained: 25 },
          { studentId: 'peer-1', marksObtained: 15 },
        ],
      },
      {
        id: 'a-kan',
        name: 'Unit Test 1',
        category: 'UnitTest',
        subjectId: 'sub-kan',
        maxMarks: 20,
        date: new Date('2026-07-11'),
        createdAt: new Date('2026-07-02'),
        subject: { id: 'sub-kan', name: 'Kannada' },
        marks: [
          { studentId: 'student-1', marksObtained: 20 },
          { studentId: 'peer-2', marksObtained: 10 },
        ],
      },
      {
        id: 'a-cs',
        name: 'Unit Test 1',
        category: 'UnitTest',
        subjectId: 'sub-cs',
        maxMarks: 30,
        date: new Date('2026-07-12'),
        createdAt: new Date('2026-07-03'),
        subject: { id: 'sub-cs', name: 'Computer Science' },
        marks: [
          { studentId: 'peer-1', marksObtained: 30 },
          { studentId: 'peer-2', marksObtained: 5 },
        ],
      },
      {
        id: 'a-hin',
        name: 'Unit Test 1',
        category: 'UnitTest',
        subjectId: 'sub-hin',
        maxMarks: 20,
        date: new Date('2026-07-13'),
        createdAt: new Date('2026-07-04'),
        subject: { id: 'sub-hin', name: 'Hindi' },
        marks: [
          { studentId: 'peer-2', marksObtained: 18 },
          { studentId: 'peer-3', marksObtained: 16 },
        ],
      },
    ]);
    prisma.user.findMany.mockResolvedValue([
      { id: 'student-1' },
      { id: 'peer-1' },
      { id: 'peer-2' },
      { id: 'peer-3' },
    ]);

    const result = await service.getStudentPerformance('NNPU1SB26KA018');

    expect(result.data.marks.subjects.map((s) => s.subjectName)).toEqual([
      'Kannada',
      'Physics',
    ]);
    expect(result.data.marks.trend.map((t) => t.subjectName)).toEqual([
      'Physics',
      'Kannada',
    ]);
    expect(result.data.marks.gradedCount).toBe(2);
    expect(result.data.marks.averagePercentage).toBe(100);
    // 25 (Physics) + 20 (Kannada) = 45; tied with peer-1's 15 + 30 = 45,
    // while the Hindi and Computer Science papers still count for those peers.
    expect(result.data.marks.sectionRank).toEqual({
      rank: 1,
      totalStudents: 4,
      totalMarks: 45,
    });
  });

  it('reports On track with no concerns when metrics are healthy', async () => {
    prisma.attendance.findMany.mockResolvedValue([
      { date: new Date('2026-06-02'), status: 'Present' },
      { date: new Date('2026-06-03'), status: 'Late' },
    ]);
    prisma.assessment.findMany.mockResolvedValue([
      {
        id: 'a1',
        name: 'Unit Test 1',
        category: 'UnitTest',
        subjectId: 'sub-math',
        maxMarks: 50,
        date: new Date('2026-07-10'),
        createdAt: new Date('2026-07-01'),
        subject: { id: 'sub-math', name: 'Mathematics' },
        marks: [
          { studentId: 'student-1', marksObtained: 45 },
          { studentId: 'peer-1', marksObtained: 30 },
        ],
      },
    ]);
    prisma.user.findMany.mockResolvedValue([
      { id: 'student-1' },
      { id: 'peer-1' },
    ]);
    prisma.invoice.findMany.mockResolvedValue([
      {
        totalAmount: 10000,
        paidAmount: 10000,
        dueDate: new Date('2026-11-01'),
      },
    ]);

    const result = await service.getStudentPerformance('nnpu1SB26KA018');

    expect(result.data.attendance.percentage).toBe(100);
    expect(result.data.marks.lastTest?.delta).toBeNull();
    expect(result.data.marks.sectionRank).toEqual({
      rank: 1,
      totalStudents: 2,
      totalMarks: 45,
    });
    expect(result.data.fees.status).toBe('Paid');
    expect(result.data.attention).toEqual([]);
    expect(result.data.status).toBe('ON_TRACK');
    expect(result.data.statusLabel).toBe('On track');
  });

  it('flags a month below 75% even when the overall attendance is healthy', async () => {
    prisma.attendance.findMany.mockResolvedValue([
      { date: new Date('2026-06-02'), status: 'Present' },
      { date: new Date('2026-06-03'), status: 'Present' },
      { date: new Date('2026-06-04'), status: 'Present' },
      { date: new Date('2026-06-05'), status: 'Present' },
      { date: new Date('2026-07-02'), status: 'Present' },
      { date: new Date('2026-07-03'), status: 'Present' },
      { date: new Date('2026-07-04'), status: 'Absent' },
      { date: new Date('2026-07-05'), status: 'Absent' },
      { date: new Date('2026-08-02'), status: 'Present' },
      { date: new Date('2026-08-03'), status: 'Present' },
      { date: new Date('2026-08-04'), status: 'Present' },
      { date: new Date('2026-08-05'), status: 'Present' },
      { date: new Date('2026-09-02'), status: 'Present' },
      { date: new Date('2026-09-03'), status: 'Present' },
      { date: new Date('2026-09-04'), status: 'Present' },
      { date: new Date('2026-09-05'), status: 'Present' },
      { date: new Date('2026-10-02'), status: 'Present' },
      { date: new Date('2026-10-03'), status: 'Present' },
      { date: new Date('2026-10-04'), status: 'Present' },
      { date: new Date('2026-10-05'), status: 'Present' },
    ]);
    prisma.assessment.findMany.mockResolvedValue([
      {
        id: 'a1',
        name: 'Unit Test 1',
        category: 'UnitTest',
        subjectId: 'sub-math',
        maxMarks: 50,
        date: new Date('2026-07-10'),
        createdAt: new Date('2026-07-01'),
        subject: { id: 'sub-math', name: 'Mathematics' },
        marks: [{ studentId: 'student-1', marksObtained: 40 }],
      },
    ]);

    const result = await service.getStudentPerformance('nnpu1SB26KA018');

    expect(result.data.attendance.percentage).toBe(90);
    expect(result.data.attendance.monthly[1]).toMatchObject({
      month: '2026-07',
      percentage: 50,
      belowRequired: true,
    });
    expect(result.data.attention).toEqual([
      expect.objectContaining({
        type: 'attendance',
        severity: 'warning',
        title: 'Low attendance in Jul',
      }),
    ]);
    expect(result.data.status).toBe('WATCH');
  });

  it('handles a student with no section without querying section data', async () => {
    prisma.auth.findFirst.mockResolvedValue({
      authId: 'nnpu1SB26KA018',
      user: { ...STUDENT, section: null },
    });

    const result = await service.getStudentPerformance('nnpu1SB26KA018');

    expect(prisma.attendance.findMany).not.toHaveBeenCalled();
    expect(prisma.assessment.findMany).not.toHaveBeenCalled();
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(result.data.student.section).toBeNull();
    expect(result.data.marks.sectionRank).toEqual({
      rank: null,
      totalStudents: 0,
      totalMarks: 0,
    });
    expect(result.data.attention).toEqual([
      expect.objectContaining({ title: 'No marks recorded yet' }),
    ]);
  });
});

describe('StudentPerformanceService roster', () => {
  it('lists active students with auth IDs and unique sections', async () => {
    const prisma = {
      academicYear: {
        findFirst: jest.fn().mockResolvedValue({ id: 'ay-1' }),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 's1',
            details: { name: 'Ananya Rao' },
            auth: { authId: 'nnpu1SB26KA018' },
            section: {
              id: 'sec-1',
              name: '1-SCI-A',
              class: { name: '1 PUC' },
              academicYear: { label: '2026-27' },
            },
          },
          {
            id: 's2',
            details: null,
            auth: { authId: 'nnpu1SB26KA019' },
            section: {
              id: 'sec-1',
              name: '1-SCI-A',
              class: { name: '1 PUC' },
              academicYear: { label: '2026-27' },
            },
          },
          {
            id: 's3',
            details: { name: 'No Auth' },
            auth: null,
            section: null,
          },
        ]),
      },
    };
    const service = new StudentPerformanceService(
      prisma as unknown as PrismaService,
      { get: jest.fn(), set: jest.fn() } as unknown as AttendanceRedisService,
      {
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      } as unknown as LoggerService,
    );

    const result = await service.getStudentPerformanceRoster();

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          role: 'Student',
          isActive: true,
          section: { academicYearId: 'ay-1' },
        },
      }),
    );
    expect(result.sections).toEqual([
      {
        id: 'sec-1',
        name: '1-SCI-A',
        className: '1 PUC',
        academicYearLabel: '2026-27',
      },
    ]);
    expect(result.students).toEqual([
      {
        id: 's1',
        authId: 'nnpu1SB26KA018',
        name: 'Ananya Rao',
        sectionId: 'sec-1',
        sectionName: '1-SCI-A',
        className: '1 PUC',
        academicYearLabel: '2026-27',
      },
      {
        id: 's2',
        authId: 'nnpu1SB26KA019',
        name: 'Student',
        sectionId: 'sec-1',
        sectionName: '1-SCI-A',
        className: '1 PUC',
        academicYearLabel: '2026-27',
      },
    ]);
  });
});
