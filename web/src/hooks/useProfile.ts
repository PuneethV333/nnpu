import { useMutation, useQueryClient } from '@tanstack/react-query';
import { markNotificationRead } from '@/api/notification';
import { useAuth } from '@/hooks/useAuth';

export const useMarkNotificationRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
};

export const useChangePassword = () => {
  const { changePassword } = useAuth();
  return useMutation({
    mutationKey: ['auth', 'change-password'],
    mutationFn: ({
      oldPassWord,
      newPassWord,
    }: {
      oldPassWord: string;
      newPassWord: string;
    }) => changePassword(oldPassWord, newPassWord),
  });
};
