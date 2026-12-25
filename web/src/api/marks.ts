import { api } from '@/lib/apiClient';
import {
  assessmentArraySchema,
  assessmentLeaderboardSchema,
  assessmentMarkArraySchema,
  assessmentSchema,
  markArraySchema,
  markEntryResponseSchema,
  mySubjectsSchema,
  pendingAssessmentArraySchema,
  type Assessment,
  type AssessmentLeaderboard,
  type AssessmentMark,
  type CreateAssessmentBody,
  type EnterMarksBody,
  type LeaderboardScope,
  type MarkArray,
  type MySubject,
  type PendingAssessmentArray,
} from '@/types/marks';

export const getMySubjects = async (
  sectionId: string,
): Promise<MySubject[]> => {
  const res = await api.get('/marks/my-subjects', { params: { sectionId } });
  return mySubjectsSchema.parse(res.data);
};

export const getAssessments = async (
  sectionId: string,
  subjectId: string,
): Promise<Assessment[]> => {
  const res = await api.get('/marks/assessment', {
    params: { sectionId, subjectId },
  });
  return assessmentArraySchema.parse(res.data);
};

export const createAssessment = async (
  body: CreateAssessmentBody,
): Promise<Assessment> => {
  const res = await api.post('/marks/assessment', body);
  return assessmentSchema.parse(res.data);
};

export const getAssessmentMarks = async (
  assessmentId: string,
): Promise<AssessmentMark[]> => {
  const res = await api.get(`/marks/assessment/${assessmentId}/marks`);
  return assessmentMarkArraySchema.parse(res.data);
};

export const enterMarks = async (
  body: EnterMarksBody,
): Promise<{ message: string }> => {
  const res = await api.post('/marks/enter', body);
  return markEntryResponseSchema.parse(res.data);
};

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

export const getAssessmentLeaderboard = async (
  assessmentId: string,
  scope: LeaderboardScope = 'section',
): Promise<AssessmentLeaderboard> => {
  const res = await api.get(`/marks/assessment/${assessmentId}/leaderboard`, {
    params: { scope },
  });
  return assessmentLeaderboardSchema.parse(res.data);
};
