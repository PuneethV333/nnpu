import { api } from '@/lib/apiClient';
import {
  ANNOUNCEMENT_BODY_MAX_LENGTH,
  announcementDetailResponseSchema,
  deleteAnnouncementResponseSchema,
  latestAnnouncementSchema,
  latestAnnouncementsResponseSchema,
  type CreateAnnouncementBody,
  type DeleteAnnouncementResponse,
  type LatestAnnouncement,
  type UpdateAnnouncementBody,
} from '@/types/announcement';

const assertBodyWithinLimit = (body?: string) => {
  if (body !== undefined && body.length > ANNOUNCEMENT_BODY_MAX_LENGTH) {
    throw new Error(
      `Announcement body must be ${ANNOUNCEMENT_BODY_MAX_LENGTH} characters or fewer.`,
    );
  }
};

/**
 * `GET /announcement/latest` — the five newest announcements visible to the
 * signed-in user.
 */
export const getLatestAnnouncements = async (): Promise<
  LatestAnnouncement[]
> => {
  const res = await api.get('/announcement/latest');
  return latestAnnouncementsResponseSchema.parse(res.data).data;
};

export const getAllAnnouncements = async (
  page = 1,
  pageSize = 10,
): Promise<LatestAnnouncement[]> => {
  const res = await api.get('/announcement/all', {
    params: { page, pageSize },
  });
  return latestAnnouncementsResponseSchema.parse(res.data).data;
};

export const getAnnouncement = async (
  id: string,
): Promise<LatestAnnouncement> => {
  const res = await api.get(`/announcement/${id}`);
  return announcementDetailResponseSchema.parse(res.data).data;
};

export const createAnnouncement = async (
  body: CreateAnnouncementBody,
): Promise<LatestAnnouncement> => {
  assertBodyWithinLimit(body.body);
  const res = await api.post('/announcement', body);
  return latestAnnouncementSchema.parse(res.data);
};

export const updateAnnouncement = async (
  id: string,
  body: UpdateAnnouncementBody,
): Promise<LatestAnnouncement> => {
  assertBodyWithinLimit(body.body);
  const res = await api.patch(`/announcement/${id}`, body);
  return latestAnnouncementSchema.parse(res.data);
};

export const deleteAnnouncement = async (
  id: string,
): Promise<DeleteAnnouncementResponse> => {
  const res = await api.delete(`/announcement/${id}`);
  return deleteAnnouncementResponseSchema.parse(res.data);
};
