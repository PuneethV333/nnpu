import { api } from '@/lib/apiClient';
import {
  sectionArraySchema,
  sectionAssignmentsSchema,
  setClassTeacherResponseSchema,
  type AssignSubjectsBody,
  type Section,
  type SectionAssignments,
  type SetClassTeacherBody,
  type SetClassTeacherResponse,
} from '@/types/section';

export type SectionYearScope = 'current' | 'all';

/** Sections the signed-in teacher is class teacher of or teaches a subject in. */
export const getMySections = async (
  academicYear: SectionYearScope = 'current',
): Promise<Section[]> => {
  const res = await api.get('/sections/mine', { params: { academicYear } });
  return sectionArraySchema.parse(res.data);
};

export const getAllSections = async (
  academicYear: SectionYearScope = 'current',
): Promise<Section[]> => {
  const res = await api.get('/sections', { params: { academicYear } });
  return sectionArraySchema.parse(res.data);
};

export const getSectionAssignments = async (
  sectionId: string,
): Promise<SectionAssignments> => {
  const res = await api.get(`/sections/${sectionId}/assignments`);
  return sectionAssignmentsSchema.parse(res.data);
};

export const setClassTeacher = async (
  sectionId: string,
  body: SetClassTeacherBody,
): Promise<SetClassTeacherResponse> => {
  const res = await api.patch(`/sections/${sectionId}/class-teacher`, body);
  return setClassTeacherResponseSchema.parse(res.data);
};

export const assignSubjects = async (
  sectionId: string,
  body: AssignSubjectsBody,
): Promise<SectionAssignments> => {
  const res = await api.post(`/sections/${sectionId}/subjects`, body);
  return sectionAssignmentsSchema.parse(res.data);
};
