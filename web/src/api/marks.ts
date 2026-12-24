import { api } from '@/lib/apiClient';
import {
  markArraySchema,
  pendingAssessmentArraySchema,
  type MarkArray,
  type PendingAssessmentArray,
} from '@/types/marks';

export const getMyMarks = async (subjectId?: string): Promise<MarkArray> => {
  const res = await api.get('/marks/me', {
    params: subjectId ? { subjectId } : undefined,
  });
  return markArraySchema.parse(res.data);
};

export const getPendingAssessments =
  async (): Promise<PendingAssessmentArray> => {
    const res = await api.get('/marks/pending');
    return pendingAssessmentArraySchema.parse(res.data);
  };
