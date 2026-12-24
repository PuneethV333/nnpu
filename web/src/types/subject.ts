import { z } from 'zod';

export const subjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  hasPractical: z.boolean(),
});
export const subjectArraySchema = z.array(subjectSchema);
export type Subject = z.infer<typeof subjectSchema>;
