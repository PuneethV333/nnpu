import { useQuery } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { getCombinations } from '@/api/combinations';

export const useGetCombinations = () => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['combinations'],
    queryFn: getCombinations,
    enabled: isAuthenticated && (role === 'Admin' || role === 'Teacher'),
  });
};
