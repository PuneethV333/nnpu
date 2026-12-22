import { api } from '@/lib/apiClient';
import { adminDashboardSchema, type AdminDashboard } from '@/types/dashboard';
import { z } from 'zod';

/**
 * `GET /dashboard/admin` — Admin only.
 *
 * The response is parsed before it is returned: this is the project's runtime
 * type boundary, the same as every other api function. A shape change should
 * fail here, with the payload in the error, rather than surface as `undefined`
 * rendered inside a stat card.
 */
export const getAdminDashboard = async (): Promise<AdminDashboard> => {
  const res = await api.get('/dashboard/admin');
  return adminDashboardSchema.parse(res.data);
};

/**
 * `GET /dashboard/today` — All authenticated users.
 *
 * Returns today's date, day type and label in the school timezone.
 * Used for greeting/date display on non-admin home pages.
 */
export const todaySchema = z.object({
  date: z.string(), // YYYY-MM-DD in school timezone
  type: z.enum(['Working', 'Weekend', 'Holiday', 'Exam', 'Event']).nullable(),
  label: z.string().nullable(),
});

export type TodayResponse = z.infer<typeof todaySchema>;

export const getToday = async (): Promise<TodayResponse> => {
  const res = await api.get('/dashboard/today');
  return todaySchema.parse(res.data);
};
