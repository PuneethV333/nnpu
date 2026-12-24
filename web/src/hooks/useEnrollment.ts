import { useMutation, useQueryClient } from '@tanstack/react-query';
import { importStudents, promoteTo2ndPuc } from '@/api/enrollment';
import type {
  ImportStudentsBody,
  PromoteTo2ndPucBody,
} from '@/types/enrollment';

const useInvalidateEnrollmentReads = () => {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['students'] });
    void queryClient.invalidateQueries({ queryKey: ['roster'] });
    void queryClient.invalidateQueries({ queryKey: ['sections'] });
  };
};

export const useImportStudents = () => {
  const invalidate = useInvalidateEnrollmentReads();
  return useMutation({
    mutationKey: ['enrollment', 'import-students'],
    mutationFn: (body: ImportStudentsBody) => importStudents(body),
    onSuccess: invalidate,
  });
};

export const usePromoteTo2ndPuc = () => {
  const invalidate = useInvalidateEnrollmentReads();
  return useMutation({
    mutationKey: ['enrollment', 'promote-2nd-puc'],
    mutationFn: (body: PromoteTo2ndPucBody) => promoteTo2ndPuc(body),
    onSuccess: (result) => {
      if (result.dryRun) return;
      invalidate();
    },
  });
};
