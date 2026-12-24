import { z } from 'zod';

export const invoiceStatusSchema = z.enum(['Pending', 'Partial', 'Paid']);
export const paymentStatusSchema = z.enum([
  'Pending',
  'Success',
  'Failed',
  'RefundRequired',
]);
export const paymentMethodSchema = z.enum([
  'RAZORPAY',
  'CASH',
  'UPI',
  'CHEQUE',
  'BANK_TRANSFER',
]);

export const feeStructureSchema = z.object({
  id: z.string(),
  sectionId: z.string(),
  academicYearId: z.string(),
  tuitionFee: z.number(),
  examFee: z.number(),
  transportFee: z.number(),
  hostelFee: z.number(),
  otherFee: z.number(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type FeeStructure = z.infer<typeof feeStructureSchema>;

export const paymentSchema = z.object({
  id: z.string(),
  invoiceId: z.string(),
  studentId: z.string(),
  amount: z.number(),
  refundAmount: z.number(),
  method: paymentMethodSchema,
  status: paymentStatusSchema,
  reference: z.string().nullable(),
  razorpayOrderId: z.string().nullable(),
  razorpayPaymentId: z.string().nullable(),
  paidAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type Payment = z.infer<typeof paymentSchema>;

export const invoiceSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  feeStructureId: z.string(),
  totalAmount: z.number(),
  paidAmount: z.number(),
  status: invoiceStatusSchema,
  dueDate: z.coerce.date(),
  description: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  feeStructure: feeStructureSchema,
  payments: z.array(paymentSchema),
});
export type Invoice = z.infer<typeof invoiceSchema>;

export const createFeeStructureSchema = z.object({
  sectionId: z.string(),
  academicYearId: z.string(),
  tuitionFee: z.number(),
  examFee: z.number(),
  transportFee: z.number(),
  hostelFee: z.number(),
  otherFee: z.number(),
});
export type CreateFeeStructureBody = z.infer<typeof createFeeStructureSchema>;

export const updateFeeStructureSchema = z.object({
  tuitionFee: z.number().optional(),
  examFee: z.number().optional(),
  transportFee: z.number().optional(),
  hostelFee: z.number().optional(),
  otherFee: z.number().optional(),
});
export type UpdateFeeStructureBody = z.infer<typeof updateFeeStructureSchema>;

export const generateInvoicesSchema = z.object({
  feeStructureId: z.string(),
  dueDate: z.string(),
  description: z.string().optional(),
});
export type GenerateInvoicesBody = z.infer<typeof generateInvoicesSchema>;

export const generateInvoicesResultSchema = z.object({
  message: z.string(),
  created: z.number(),
  skipped: z.number(),
});
export type GenerateInvoicesResult = z.infer<
  typeof generateInvoicesResultSchema
>;

export const feeBreakdownSchema = z.object({
  tuition: z.number(),
  exam: z.number(),
  transport: z.number(),
  hostel: z.number(),
  other: z.number(),
});

export const studentPaymentSchema = z.object({
  id: z.string(),
  amount: z.number(),
  refundAmount: z.number(),
  method: paymentMethodSchema,
  status: paymentStatusSchema,
  reference: z.string().nullable(),
  paidAt: z.coerce.date().nullable(),
});
export type StudentPayment = z.infer<typeof studentPaymentSchema>;

export const studentInvoiceSchema = z.object({
  id: z.string(),
  dueDate: z.coerce.date(),
  status: invoiceStatusSchema,
  totalAmount: z.number(),
  paidAmount: z.number(),
  balanceAmount: z.number(),
  description: z.string().nullable(),
  feeBreakdown: feeBreakdownSchema,
  payments: z.array(studentPaymentSchema),
});
export type StudentInvoice = z.infer<typeof studentInvoiceSchema>;

export const studentInvoicesSchema = z.array(studentInvoiceSchema);

export const personalDetailsSchema = z.object({
  id: z.string(),
  name: z.string(),
  profilePic: z.string(),
  email: z.string(),
});

export const singleInvoiceSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  feeStructureId: z.string(),
  totalAmount: z.number(),
  paidAmount: z.number(),
  status: invoiceStatusSchema,
  dueDate: z.coerce.date(),
  description: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  feeStructure: feeStructureSchema,
  payments: z.array(paymentSchema),
  student: z.object({
    id: z.string(),
    details: personalDetailsSchema.nullable(),
  }),
});
export type SingleInvoice = z.infer<typeof singleInvoiceSchema>;

export type ManualPaymentMethod = 'CASH' | 'UPI' | 'CHEQUE' | 'BANK_TRANSFER';

export const manualPaymentResponseSchema = z.object({
  paymentId: z.string(),
  invoiceId: z.string(),
  method: z.string(),
  amount: z.number(),
  totalAmount: z.number(),
  paidAmount: z.number(),
  balanceAmount: z.number(),
});
export type ManualPaymentResponse = z.infer<typeof manualPaymentResponseSchema>;

export const voidPendingResponseSchema = z.object({
  voided: z.boolean(),
  paymentId: z.string(),
  invoiceId: z.string(),
  previousAmount: z.number(),
  razorpayOrderId: z.string().nullable(),
  reference: z.string(),
});
export type VoidPendingResponse = z.infer<typeof voidPendingResponseSchema>;

export const resolveRefundResponseSchema = z.object({
  paymentId: z.string(),
  invoiceId: z.string(),
  resolvedRefundAmount: z.number(),
  status: z.literal('Success'),
  reference: z.string().nullable(),
});
export type ResolveRefundResponse = z.infer<typeof resolveRefundResponseSchema>;

export const paymentOrderSchema = z.object({
  orderId: z.string(),
  amount: z.number(),
  currency: z.string(),
  key: z.string(),
});
export type PaymentOrder = z.infer<typeof paymentOrderSchema>;

export const verifyPaymentPayloadSchema = z.object({
  razorpay_order_id: z.string(),
  razorpay_payment_id: z.string(),
  razorpay_signature: z.string(),
});
export type VerifyPaymentPayload = z.infer<typeof verifyPaymentPayloadSchema>;

export const verifyPaymentResponseSchema = z.object({
  alreadyProcessed: z.boolean(),
  refundRequired: z.boolean().optional(),
  refundAmount: z.number().optional(),
});
export type VerifyPaymentResponse = z.infer<typeof verifyPaymentResponseSchema>;
