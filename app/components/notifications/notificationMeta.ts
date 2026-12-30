import type { Feather } from '@expo/vector-icons';
import type { Notification } from '@/src/types/notification';

export const NOTIFICATION_TYPE_META: Record<
  Notification['type'],
  { label: string; icon: keyof typeof Feather.glyphMap; color: string }
> = {
  AttendancePending: { label: 'Attendance pending', icon: 'clock', color: '#D97706' },
  AttendanceUpdated: { label: 'Attendance updated', icon: 'check-circle', color: '#16A34A' },
  MarksPublished: { label: 'Marks published', icon: 'award', color: '#2563EB' },
  NewAnnouncement: { label: 'Announcement', icon: 'volume-2', color: '#7C3AED' },
  TimetableUpdated: { label: 'Timetable updated', icon: 'calendar', color: '#0891B2' },
  FeeDue: { label: 'Fee due', icon: 'credit-card', color: '#D97706' },
  PaymentSuccessful: { label: 'Payment successful', icon: 'check-circle', color: '#16A34A' },
  BookIssued: { label: 'Book issued', icon: 'book-open', color: '#2563EB' },
  BookDueSoon: { label: 'Book due soon', icon: 'clock', color: '#D97706' },
  BookOverdue: { label: 'Book overdue', icon: 'alert-circle', color: '#DC2626' },
  BookReservationReady: { label: 'Book ready for pickup', icon: 'bookmark', color: '#16A34A' },
  LibraryFineAdded: { label: 'Library fine added', icon: 'credit-card', color: '#D97706' },
  InventoryLowStock: { label: 'Inventory low stock', icon: 'package', color: '#DC2626' },
  InventoryWriteOffRequested: { label: 'Write-off requested', icon: 'clipboard', color: '#D97706' },
  InventoryWriteOffDecided: { label: 'Write-off decided', icon: 'check-circle', color: '#16A34A' },
  InventoryFineAdded: { label: 'Inventory fine added', icon: 'credit-card', color: '#D97706' },
  Unknown: { label: 'Notification', icon: 'bell', color: '#6B7280' },
};

/** Meta for a type, with a generic fallback for anything unmapped. */
export const notificationMetaFor = (type: Notification['type']) =>
  NOTIFICATION_TYPE_META[type] ?? NOTIFICATION_TYPE_META.Unknown;
