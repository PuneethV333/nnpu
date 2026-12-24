import { api } from '@/lib/apiClient';
import { ADMIN_REQUEST_TIMEOUT_MS } from './timeouts';
import {
  setupYearResultSchema,
  type SetupYearBody,
  type SetupYearResult,
} from '@/types/yearSetup';

export const setupYear = async (
  body: SetupYearBody,
): Promise<SetupYearResult> => {
  const res = await api.post('/academic-years/setup', body, {
    timeout: ADMIN_REQUEST_TIMEOUT_MS,
  });
  return setupYearResultSchema.parse(res.data);
};
