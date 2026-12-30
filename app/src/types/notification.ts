import { z } from "zod";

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
 * Unknown types fall back to `Unknown` rather than failing the whole list, so
 * a server-side addition does not hide every other notification.
 */
export const notificationTypeEnum = z
  .enum([...KNOWN_NOTIFICATION_TYPES, 'Unknown'])
  .catch('Unknown');

export const notificationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  type: notificationTypeEnum,
  title: z.string(),
  body: z.string(),
  isRead: z.boolean(),
  createdAt: z.coerce.date(),
})

export const notificationArraySchema = z.array(notificationSchema);

export type Notification = z.infer<typeof notificationSchema>;
export type NotificationArray = z.infer<typeof notificationArraySchema>;

export const platformEnum = z.enum(['android', 'ios']);

export const registerDeviceSchema = z.object({
  token: z.string(),
  platform: platformEnum,
});

export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;