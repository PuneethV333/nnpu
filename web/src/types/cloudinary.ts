import { z } from 'zod';

export const cloudinaryUploadResponseSchema = z.object({
  secure_url: z.url(),
  public_id: z.string(),
});
