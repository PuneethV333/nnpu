import { useMutation, useQueryClient } from '@tanstack/react-query';
import { setupYear } from '../api/yearSetup';
import type { SetupYearBody } from '../types/yearSetup';

export const useSetupYear = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['academic-years', 'setup'],
    mutationFn: (body: SetupYearBody) => setupYear(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-sections'] });
      queryClient.invalidateQueries({ queryKey: ['my-sections'] });
      queryClient.invalidateQueries({ queryKey: ['my-subjects'] });
      queryClient.invalidateQueries({ queryKey: ['section-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['time-table'] });
      // Year setup changes section/staffing data that the admin dashboard and
      // teacher pickers read, so invalidate those caches too.
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
    },
  });
};
