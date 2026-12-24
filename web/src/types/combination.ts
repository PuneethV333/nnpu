import { z } from 'zod';

export const streamSchema = z.enum(['Science', 'Commerce']);
export type Stream = z.infer<typeof streamSchema>;

export const combinationSchema = z.object({
  id: z.string(),
  stream: streamSchema,
  code: z.string(),
  idCode: z.string(),
  name: z.string(),
});
export const combinationArraySchema = z.array(combinationSchema);
export type Combination = z.infer<typeof combinationSchema>;
