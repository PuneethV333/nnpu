import { api } from '@/lib/apiClient';
import { INVOICE_GENERATION_TIMEOUT_MS } from './timeouts';
import {
  createFeeStructureSchema,
  feeStructureSchema,
  generateInvoicesResultSchema,
  manualPaymentResponseSchema,
  resolveRefundResponseSchema,
  singleInvoiceSchema,
  studentInvoicesSchema,
  voidPendingResponseSchema,
  type CreateFeeStructureBody,
  type FeeStructure,
  type GenerateInvoicesBody,
  type GenerateInvoicesResult,
  type ManualPaymentMethod,
  type ManualPaymentResponse,
  type ResolveRefundResponse,
  type SingleInvoice,
  type StudentInvoice,
  type UpdateFeeStructureBody,
  type VoidPendingResponse,
} from '@/types/fees';

export const createFeeStructure = async (
  body: CreateFeeStructureBody,
): Promise<FeeStructure> => {
  createFeeStructureSchema.parse(body);
  const res = await api.post('/fees/structure', body);
  return feeStructureSchema.parse(res.data);
};

export const getFeeStructure = async (
  sectionId: string,
  academicYearId: string,
): Promise<FeeStructure> => {
  const res = await api.get('/fees/structure', {
    params: { sectionId, academicYearId },
  });
  return feeStructureSchema.parse(res.data);
};

export const updateFeeStructure = async (
  id: string,
  body: UpdateFeeStructureBody,
): Promise<FeeStructure> => {
  const res = await api.patch(`/fees/structure/${id}`, body);
  return feeStructureSchema.parse(res.data);
};

export const generateInvoices = async (
  body: GenerateInvoicesBody,
): Promise<GenerateInvoicesResult> => {
  const res = await api.post('/fees/invoices/generate', body, {
    timeout: INVOICE_GENERATION_TIMEOUT_MS,
  });
  return generateInvoicesResultSchema.parse(res.data);
};

export const getStudentInvoices = async (
  studentId: string,
): Promise<StudentInvoice[]> => {
  const res = await api.get(`/fees/invoices/student/${studentId}`);
  return studentInvoicesSchema.parse(res.data);
};

export const getInvoice = async (id: string): Promise<SingleInvoice> => {
  const res = await api.get(`/fees/invoices/${id}`);
  return singleInvoiceSchema.parse(res.data);
};

export const recordManualPayment = async (
  invoiceId: string,
  body: { method: ManualPaymentMethod; amount?: number; reference?: string },
): Promise<ManualPaymentResponse> => {
  const res = await api.post(`/fees/invoices/${invoiceId}/manual-payment`, body);
  return manualPaymentResponseSchema.parse(res.data);
};

export const voidPendingPayment = async (
  invoiceId: string,
  body?: { reason?: string },
): Promise<VoidPendingResponse> => {
  const res = await api.post(
    `/fees/invoices/${invoiceId}/void-pending`,
    body ?? {},
  );
  return voidPendingResponseSchema.parse(res.data);
};

export const resolveRefund = async (
  paymentId: string,
  body?: { reference?: string },
): Promise<ResolveRefundResponse> => {
  const res = await api.post(
    `/fees/payments/${paymentId}/resolve-refund`,
    body ?? {},
  );
  return resolveRefundResponseSchema.parse(res.data);
};
