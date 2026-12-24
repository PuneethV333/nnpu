import { api } from '@/lib/apiClient';
import { combinationArraySchema, type Combination } from '@/types/combination';

export const getCombinations = async (): Promise<Combination[]> => {
  const res = await api.get('/combinations');
  return combinationArraySchema.parse(res.data);
};
