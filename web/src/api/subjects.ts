import { api } from '@/lib/apiClient';
import { subjectArraySchema, type Subject } from '@/types/subject';

export const getSubjects = async (): Promise<Subject[]> => {
  const res = await api.get('/subjects');
  return subjectArraySchema.parse(res.data);
};
