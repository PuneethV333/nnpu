import { z } from 'zod';

/**
 * Mirrors the Prisma `AnnouncementTypes` enum.
 *
 * The API sends the enum value, not a label — "TimetableUpdate" is what the
 * dashboard's badge maps to the word "Timetable" (`lib/announcementType.ts`).
 */
export const announcementTypeSchema = z.enum([
  'Holiday',
  'TimetableUpdate',
  'ResultUpdate',
  'Normal',
  'Exam',
]);
export type AnnouncementType = z.infer<typeof announcementTypeSchema>;

export const announcementAudienceSchema = z.enum([
  'Global',
  'School',
  'Section',
]);
export type AnnouncementAudience = z.infer<
  typeof announcementAudienceSchema
>;

/**
 * One row of `GET /announcement/latest`.
 *
 * This is the server's `latest` projection, not the full record: it carries
 * the author's display name and picture instead of an author id, so the card
 * needs no second request. `profilePic` is `z.string()` and not nullable
 * because `toLatest()` coalesces a missing picture to `''` — see
 * `announcement.service.ts`.
 */
export const latestAnnouncementSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  body: z.string(),
  type: announcementTypeSchema,
  profilePic: z.string(),
  // `nullish` for the same reason as the app: pre-existing Redis cache
  // entries predate these fields.
  isPinned: z.boolean().nullish(),
  examEndsAt: z.string().nullish(),
  imageUrl: z.string().nullish(),
});
export type LatestAnnouncement = z.infer<typeof latestAnnouncementSchema>;

const sourceSchema = z.enum(['db', 'redis']);

export const latestAnnouncementsResponseSchema = z.object({
  data: z.array(latestAnnouncementSchema),
  source: sourceSchema,
});
export type LatestAnnouncementsResponse = z.infer<
  typeof latestAnnouncementsResponseSchema
>;

export const announcementDetailResponseSchema = z.object({
  data: latestAnnouncementSchema,
  source: sourceSchema,
});

export const deleteAnnouncementResponseSchema = z.object({
  deleted: z.boolean(),
  id: z.string(),
});
export type DeleteAnnouncementResponse = z.infer<
  typeof deleteAnnouncementResponseSchema
>;

export const ANNOUNCEMENT_BODY_MAX_LENGTH = 1000;

export interface CreateAnnouncementBody {
  title: string;
  body: string;
  type: AnnouncementType;
  audience: AnnouncementAudience;
  isPinned?: boolean;
  examEndsAt?: string;
  imageUrl?: string | null;
  sectionId?: string;
}

export type UpdateAnnouncementBody = Partial<CreateAnnouncementBody>;
