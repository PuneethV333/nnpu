import { useMutation, useQueryClient } from '@tanstack/react-query';
import { markNotificationRead } from '@/api/notification';
import { useAuth } from '@/hooks/useAuth';
import type { Notification } from '@/types/notification';

export const useMarkNotificationRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const previous = queryClient.getQueryData<Notification[]>([
        'notifications',
      ]);
      queryClient.setQueryData<Notification[]>(['notifications'], (old) =>
        old
          ? old.map((item) =>
              item.id === id ? { ...item, isRead: true } : item,
            )
          : old,
      );
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['notifications'], context.previous);
      }
    },
    onSettled: () => {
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
