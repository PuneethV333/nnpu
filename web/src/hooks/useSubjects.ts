import { useQuery } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { getSubjects } from '@/api/subjects';

export const useGetSubjects = () => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['subjects'],
    queryFn: getSubjects,
    enabled: isAuthenticated && (role === 'Admin' || role === 'Teacher'),
  });
};
