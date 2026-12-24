import { api } from '@/lib/apiClient';
import {
  assessmentArraySchema,
  assessmentMarkArraySchema,
  assessmentSchema,
  markEntryResponseSchema,
  mySubjectsSchema,
  type Assessment,
  type AssessmentMark,
  type CreateAssessmentBody,
  type EnterMarksBody,
  type MySubject,
} from '@/types/marks';

export const getMySubjects = async (sectionId: string): Promise<MySubject[]> => {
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
