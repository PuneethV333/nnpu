import type {
  AssessmentCategory,
  InvoiceStatus,
  SecondLanguage,
  Stream,
} from '@/generated/prisma';

export type StudentPerformanceStatus = 'ON_TRACK' | 'WATCH' | 'NEEDS_HELP';

export type StudentPerformanceStatusLabel = 'On track' | 'Watch' | 'Needs help';

export interface StudentPerformanceAttentionItem {
  type: 'attendance' | 'marks' | 'fees' | 'other';
  severity: 'warning' | 'critical';
  title: string;
  message: string;
  subjectId?: string;
}

export interface StudentPerformanceMonthlyAttendance {
  /** `YYYY-MM` in the school timezone's calendar month. */
  month: string;
  /** Short month label, e.g. `Jun`. */
  label: string;
  present: number;
  absent: number;
  late: number;
  /** Present + Absent + Late. */
  marked: number;
  percentage: number;
  /** True only when the month has marked days and is below the requirement. */
  belowRequired: boolean;
}

export interface StudentPerformanceSubjectComparison {
  subjectId: string;
  subjectName: string;
  studentPercentage: number | null;
  classAveragePercentage: number | null;
  /** Student percentage minus class average, in percentage points. */
  delta: number | null;
}

export interface StudentPerformanceTrendPoint {
  assessmentId: string;
  assessmentName: string;
  subjectId: string;
  subjectName: string;
  category: AssessmentCategory;
  date: string | null;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
}

export interface StudentPerformanceLastTest extends StudentPerformanceTrendPoint {
  /** Percentage-point change from the previous recorded test, or null. */
  delta: number | null;
}

export interface StudentPerformance {
  student: {
    id: string;
    authId: string;
    name: string;
    profilePic: string | null;
    isActive: boolean;
    language: SecondLanguage | null;
    section: {
      id: string;
      name: string;
      classId: string;
      className: string;
      academicYearId: string;
      academicYearLabel: string;
    } | null;
    combination: {
      id: string;
      code: string;
      name: string;
      stream: Stream;
    } | null;
  };
  attendance: {
    requiredPercentage: number;
    percentage: number;
    present: number;
    absent: number;
    late: number;
    marked: number;
    monthly: StudentPerformanceMonthlyAttendance[];
  };
  marks: {
    averagePercentage: number;
    gradedCount: number;
    lastTest: StudentPerformanceLastTest | null;
    subjects: StudentPerformanceSubjectComparison[];
    trend: StudentPerformanceTrendPoint[];
    sectionRank: {
      rank: number | null;
      totalStudents: number;
      totalMarks: number;
    };
  };
  fees: {
    totalAmount: number;
    paidAmount: number;
    dueAmount: number;
    status: InvoiceStatus | 'NoInvoices';
    invoiceCount: number;
    pendingInvoiceCount: number;
    nextDueDate: string | null;
    overdue: boolean;
  };
  status: StudentPerformanceStatus;
  statusLabel: StudentPerformanceStatusLabel;
  attention: StudentPerformanceAttentionItem[];
}

export interface StudentPerformanceResponse {
  source: 'redis' | 'db';
  data: StudentPerformance;
}

export interface StudentPerformanceRosterStudent {
  id: string;
  authId: string;
  name: string;
  sectionId: string | null;
  sectionName: string | null;
  className: string | null;
  academicYearLabel: string | null;
}

export interface StudentPerformanceRosterSection {
  id: string;
  name: string;
  className: string;
  academicYearLabel: string;
}

export interface StudentPerformanceRosterResponse {
  sections: StudentPerformanceRosterSection[];
  students: StudentPerformanceRosterStudent[];
}
