import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createAnnouncement,
  deleteAnnouncement,
  getAllAnnouncements,
  getAnnouncement,
  getLatestAnnouncements,
  updateAnnouncement,
} from '@/api/announcement';
import { uploadAnnouncementImage } from '@/api/cloudinary';
import type {
  CreateAnnouncementBody,
  UpdateAnnouncementBody,
} from '@/types/announcement';
import { useAuth } from '@/hooks/useAuth';

export const useLatestAnnouncements = () => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['announcements', 'latest'],
    queryFn: getLatestAnnouncements,
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
};

export const useAnnouncement = (id: string) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['announcements', 'detail', id],
    queryFn: () => getAnnouncement(id),
    enabled: isAuthenticated && !!id,
  });
};

export const useAnnouncements = (page = 1, pageSize = 10) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['announcements', 'all', page, pageSize],
    queryFn: () => getAllAnnouncements(page, pageSize),
    enabled: isAuthenticated,
  });
};

const useInvalidateAnnouncements = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: ['announcements'] });
};

export type CreateAnnouncementInput = {
  body: CreateAnnouncementBody;
  image?: File | null;
};

export const useCreateAnnouncement = () => {
  const invalidate = useInvalidateAnnouncements();
  return useMutation({
    mutationKey: ['announcements', 'create'],
    mutationFn: async ({ body, image }: CreateAnnouncementInput) => {
      if (!image) return createAnnouncement(body);
      const imageUrl = await uploadAnnouncementImage(image);
      return createAnnouncement({ ...body, imageUrl });
    },
    onSuccess: invalidate,
  });
};

export type UpdateAnnouncementInput = {
  id: string;
  body: UpdateAnnouncementBody;
  image?: File | null;
};

export const useUpdateAnnouncement = () => {
  const invalidate = useInvalidateAnnouncements();
  return useMutation({
    mutationKey: ['announcements', 'update'],
    mutationFn: async ({ id, body, image }: UpdateAnnouncementInput) => {
      if (image === undefined) return updateAnnouncement(id, body);
      if (image === null) {
        return updateAnnouncement(id, { ...body, imageUrl: null });
      }
      const imageUrl = await uploadAnnouncementImage(image);
      return updateAnnouncement(id, { ...body, imageUrl });
    },
    onSuccess: invalidate,
  });
};

export const useDeleteAnnouncement = () => {
  const invalidate = useInvalidateAnnouncements();
  return useMutation({
    mutationKey: ['announcements', 'delete'],
    mutationFn: (id: string) => deleteAnnouncement(id),
    onSuccess: invalidate,
  });
};
