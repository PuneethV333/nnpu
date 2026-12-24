import { useMutation, useQueryClient } from '@tanstack/react-query';
import { setupYear } from '@/api/yearSetup';
import type { SetupYearBody } from '@/types/yearSetup';

export const useSetupYear = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['academic-years', 'setup'],
    mutationFn: (body: SetupYearBody) => setupYear(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sections'] });
      void queryClient.invalidateQueries({ queryKey: ['section-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['time-table'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['teachers'] });
    },
  });
};
