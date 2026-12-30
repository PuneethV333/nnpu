import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Library,
  PackageOpen,
  Volume2,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationType } from '@/types/notification';

/**
 * Label, icon and colour per notification type, from
 * `app/components/notifications/notificationMeta.ts`.
 */
export const NOTIFICATION_META: Record<
  NotificationType,
  { label: string; icon: LucideIcon; color: string }
> = {
  AttendancePending: {
    label: 'Attendance pending',
    icon: Clock,
    color: '#D97706',
  },
  AttendanceUpdated: {
    label: 'Attendance updated',
    icon: CheckCircle2,
    color: '#16A34A',
  },
  MarksPublished: { label: 'Marks published', icon: Award, color: '#2563EB' },
  NewAnnouncement: {
    label: 'Announcement',
    icon: Volume2,
    color: '#7C3AED',
  },
  TimetableUpdated: {
    label: 'Timetable updated',
    icon: Calendar,
    color: '#0891B2',
  },
  FeeDue: { label: 'Fee due', icon: CreditCard, color: '#D97706' },
  PaymentSuccessful: {
    label: 'Payment successful',
    icon: CheckCircle2,
    color: '#16A34A',
  },
  BookIssued: { label: 'Book issued', icon: BookOpen, color: '#2563EB' },
  BookDueSoon: { label: 'Book due soon', icon: Clock, color: '#D97706' },
  BookOverdue: { label: 'Book overdue', icon: Clock, color: '#DC2626' },
  BookReservationReady: {
    label: 'Book ready for pickup',
    icon: Library,
    color: '#16A34A',
  },
  LibraryFineAdded: {
    label: 'Library fine added',
    icon: CreditCard,
    color: '#D97706',
  },
  InventoryLowStock: {
    label: 'Inventory low stock',
    icon: PackageOpen,
    color: '#DC2626',
  },
};
