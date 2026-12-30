import { z } from 'zod';

export const KNOWN_NOTIFICATION_TYPES = [
  'AttendancePending',
  'AttendanceUpdated',
  'MarksPublished',
  'NewAnnouncement',
  'TimetableUpdated',
  'FeeDue',
  'PaymentSuccessful',
  'BookIssued',
  'BookDueSoon',
  'BookOverdue',
  'BookReservationReady',
  'LibraryFineAdded',
  'InventoryLowStock',
  'InventoryWriteOffRequested',
  'InventoryWriteOffDecided',
  'InventoryFineAdded',
] as const;

/**
 * A notification type this build does not know about is parsed as `Unknown`
 * instead of failing the whole list. The server can add a type before every
 * client has updated; one new row must not hide all the user's notifications.
 */
export const notificationTypeSchema = z
  .enum([...KNOWN_NOTIFICATION_TYPES, 'Unknown'])
  .catch('Unknown');
export type NotificationType = z.infer<typeof notificationTypeSchema>;

/** `GET /notification` returns a bare array, not a `{ data }` envelope. */
export const notificationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  isRead: z.boolean(),
  createdAt: z.coerce.date(),
});
export type Notification = z.infer<typeof notificationSchema>;

export const notificationListSchema = z.array(notificationSchema);
