import { AnnouncementTypes } from '@/generated/prisma';
import { z } from 'zod';

export const latestSchema = z.object({
  name: z.string(),
  title: z.string(),
  type: z.enum(AnnouncementTypes),
  body: z.string(),
  profilePic: z.string(),
  id: z.string(),
  isPinned: z.boolean(),
  examEndsAt: z.string().nullable(),
  imageUrl: z.string().nullable(),
});

export type latest = z.infer<typeof latestSchema>;
