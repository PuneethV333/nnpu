import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  getMyNotifications,
  markNotificationRead,
  registerDeviceToken,
} from '../api/notification';

export const useGetNotifications = () => {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: ['notifications'],
    queryFn: getMyNotifications,
    enabled: isAuthenticated,
  });
};

/**
 * A single notification read from the same cache as the list. Opening a row
 * navigates with an id that came from the list, so this is already primed;
 * sharing the query key keeps the detail screen in sync with mark-as-read
 * invalidations and pull-to-refresh.
 */
export const useGetNotification = (id: string) => {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: ['notifications'],
    queryFn: getMyNotifications,
    enabled: isAuthenticated,
    select: (notifications) => notifications.find((n) => n.id === id),
  });
};

export const useMarkNotificationRead = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
};

export const useRegisterDevice = () => {
  return useMutation({
    mutationFn: registerDeviceToken,
  });
};