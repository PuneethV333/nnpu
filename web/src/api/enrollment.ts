import { api } from '@/lib/apiClient';
import { ROSTER_IMPORT_TIMEOUT_MS } from './timeouts';
import {
  importStudentsResponseSchema,
  promoteTo2ndPucResponseSchema,
  type ImportStudentsBody,
  type ImportStudentsResponse,
  type PromoteTo2ndPucBody,
  type PromoteTo2ndPucResponse,
} from '@/types/enrollment';

export const importStudents = async (
  body: ImportStudentsBody,
): Promise<ImportStudentsResponse> => {
  const form = new FormData();
  form.append('sectionId', body.sectionId);
  form.append('year', String(body.year));
  form.append('file', body.file);

  const res = await api.post('/enrollment/students/import', form, {
    timeout: ROSTER_IMPORT_TIMEOUT_MS,
  });
  return importStudentsResponseSchema.parse(res.data);
};

export const promoteTo2ndPuc = async (
  body: PromoteTo2ndPucBody,
): Promise<PromoteTo2ndPucResponse> => {
  const res = await api.post('/enrollment/promote-2nd-puc', body);
  return promoteTo2ndPucResponseSchema.parse(res.data);
};
