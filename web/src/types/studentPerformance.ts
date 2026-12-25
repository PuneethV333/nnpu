import { z } from 'zod';
import { assessmentCategorySchema } from '@/types/marks';

export const studentPerformanceStatusSchema = z.enum([
  'ON_TRACK',
  'WATCH',
  'NEEDS_HELP',
]);
export type StudentPerformanceStatus = z.infer<
  typeof studentPerformanceStatusSchema
>;

export const studentPerformanceAttentionItemSchema = z.object({
  type: z.enum(['attendance', 'marks', 'fees', 'other']),
  severity: z.enum(['warning', 'critical']),
  title: z.string(),
  message: z.string(),
  subjectId: z.string().optional(),
});
export type StudentPerformanceAttentionItem = z.infer<
  typeof studentPerformanceAttentionItemSchema
>;

const monthlyAttendanceSchema = z.object({
  month: z.string(),
  label: z.string(),
  present: z.number(),
  absent: z.number(),
  late: z.number(),
  marked: z.number(),
  percentage: z.number(),
  belowRequired: z.boolean(),
});

const subjectComparisonSchema = z.object({
  subjectId: z.string(),
  subjectName: z.string(),
  studentPercentage: z.number().nullable(),
  classAveragePercentage: z.number().nullable(),
  delta: z.number().nullable(),
});

const trendPointSchema = z.object({
  assessmentId: z.string(),
  assessmentName: z.string(),
  subjectId: z.string(),
  subjectName: z.string(),
  category: assessmentCategorySchema,
  date: z.string().nullable(),
  marksObtained: z.number(),
  maxMarks: z.number(),
  percentage: z.number(),
});

const lastTestSchema = trendPointSchema.extend({
  delta: z.number().nullable(),
});

export const studentPerformanceSchema = z.object({
  student: z.object({
    id: z.string(),
    authId: z.string(),
    name: z.string(),
    profilePic: z.string().nullable(),
    isActive: z.boolean(),
    language: z.string().nullable(),
    section: z
      .object({
        id: z.string(),
        name: z.string(),
        classId: z.string(),
        className: z.string(),
        academicYearId: z.string(),
        academicYearLabel: z.string(),
      })
      .nullable(),
    combination: z
      .object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
        stream: z.string(),
      })
      .nullable(),
  }),
  attendance: z.object({
    requiredPercentage: z.number(),
    percentage: z.number(),
    present: z.number(),
    absent: z.number(),
    late: z.number(),
    marked: z.number(),
    monthly: z.array(monthlyAttendanceSchema),
  }),
  marks: z.object({
    averagePercentage: z.number(),
    gradedCount: z.number(),
    lastTest: lastTestSchema.nullable(),
    subjects: z.array(subjectComparisonSchema),
    trend: z.array(trendPointSchema),
    sectionRank: z.object({
      rank: z.number().nullable(),
      totalStudents: z.number(),
      totalMarks: z.number(),
    }),
  }),
  fees: z.object({
    totalAmount: z.number(),
    paidAmount: z.number(),
    dueAmount: z.number(),
    status: z.enum(['Paid', 'Partial', 'Pending', 'NoInvoices']),
    invoiceCount: z.number(),
    pendingInvoiceCount: z.number(),
    nextDueDate: z.string().nullable(),
    overdue: z.boolean(),
  }),
  status: studentPerformanceStatusSchema,
  statusLabel: z.string(),
  attention: z.array(studentPerformanceAttentionItemSchema),
});

export const studentPerformanceResponseSchema = z.object({
  source: z.enum(['redis', 'db']),
  data: studentPerformanceSchema,
});
export type StudentPerformance = z.infer<typeof studentPerformanceSchema>;
export type StudentPerformanceResponse = z.infer<
  typeof studentPerformanceResponseSchema
>;

export const studentPerformanceRosterSchema = z.object({
  sections: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      className: z.string(),
      academicYearLabel: z.string(),
    }),
  ),
  students: z.array(
    z.object({
      id: z.string(),
      authId: z.string(),
      name: z.string(),
      sectionId: z.string().nullable(),
      sectionName: z.string().nullable(),
      className: z.string().nullable(),
      academicYearLabel: z.string().nullable(),
    }),
  ),
});
export type StudentPerformanceRoster = z.infer<
  typeof studentPerformanceRosterSchema
>;
export type StudentPerformanceRosterStudent =
  StudentPerformanceRoster['students'][number];
