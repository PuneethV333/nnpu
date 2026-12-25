import { api } from '@/lib/apiClient';
import {
  studentPerformanceResponseSchema,
  studentPerformanceRosterSchema,
  type StudentPerformanceResponse,
  type StudentPerformanceRoster,
} from '@/types/studentPerformance';

export const getStudentPerformance = async (
  authId: string,
): Promise<StudentPerformanceResponse> => {
  const res = await api.get(
    `/student-performance/${encodeURIComponent(authId.trim())}`,
  );
  return studentPerformanceResponseSchema.parse(res.data);
};

export const getStudentPerformanceRoster =
  async (): Promise<StudentPerformanceRoster> => {
    const res = await api.get('/student-performance/students');
    return studentPerformanceRosterSchema.parse(res.data);
  };
