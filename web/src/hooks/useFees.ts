import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  createFeeStructure,
  createPaymentOrder,
  generateInvoices,
  getFeeStructure,
  getMyInvoices,
  getStudentInvoices,
  recordManualPayment,
  resolveRefund,
  updateFeeStructure,
  verifyPayment,
  voidPendingPayment,
} from '@/api/fees';
import type {
  CreateFeeStructureBody,
  GenerateInvoicesBody,
  ManualPaymentMethod,
  UpdateFeeStructureBody,
  VerifyPaymentPayload,
} from '@/types/fees';

export const useGetFeeStructure = (
  sectionId: string,
  academicYearId: string,
) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['fee-structure', sectionId, academicYearId],
    queryFn: () => getFeeStructure(sectionId, academicYearId),
    enabled:
      isAuthenticated &&
      (role === 'Admin' || role === 'Teacher') &&
      !!sectionId &&
      !!academicYearId,
  });
};

export const useCreateFeeStructure = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFeeStructureBody) => createFeeStructure(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['fee-structure'] });
    },
  });
};

export const useUpdateFeeStructure = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateFeeStructureBody }) =>
      updateFeeStructure(id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['fee-structure'] });
    },
  });
};

export const useGenerateInvoices = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: GenerateInvoicesBody) => generateInvoices(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['student-invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['invoice'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};

export const useGetStudentInvoices = (studentId: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['student-invoices', studentId],
    queryFn: () => getStudentInvoices(studentId),
    enabled: isAuthenticated && role === 'Admin' && !!studentId,
  });
};

export const useRecordManualPayment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['fees', 'manual-payment'],
    mutationFn: ({
      invoiceId,
      ...body
    }: {
      invoiceId: string;
      method: ManualPaymentMethod;
      amount?: number;
      reference?: string;
    }) => recordManualPayment(invoiceId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['student-invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['invoice'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};

export const useVoidPendingPayment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['fees', 'void-pending'],
    mutationFn: ({
      invoiceId,
      reason,
    }: {
      invoiceId: string;
      reason?: string;
    }) => voidPendingPayment(invoiceId, reason ? { reason } : undefined),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['student-invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['invoice'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};

export const useResolveRefund = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['fees', 'resolve-refund'],
    mutationFn: ({
      paymentId,
      reference,
    }: {
      paymentId: string;
      reference?: string;
    }) => resolveRefund(paymentId, reference ? { reference } : undefined),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['student-invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['invoice'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};

export const useGetMyInvoices = () => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['my-invoices'],
    queryFn: getMyInvoices,
    enabled: isAuthenticated && role === 'Student',
  });
};

export const useCreatePaymentOrder = () => {
  return useMutation({
    mutationKey: ['fees', 'payment-order'],
    mutationFn: (invoiceId: string) => createPaymentOrder(invoiceId),
  });
};

export const useVerifyPayment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['fees', 'verify-payment'],
    mutationFn: (payload: VerifyPaymentPayload) => verifyPayment(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['invoice'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};
