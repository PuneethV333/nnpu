import { InternalController } from './internal.controller';
import type { AnnouncementService } from '@/announcement/announcement.service';
import type { AttendanceService } from '@/attendance/attendance.service';
import type { AttendanceReminderService } from '@/attendance/attendance-reminder.service';
import type { SmsDispatchService } from '@/attendance/sms-dispatch.service';
import type { FeesService } from '@/fees/fees.service';
import type { LibraryService } from '@/library/library.service';

describe('InternalController', () => {
  let controller: InternalController;
  let attendanceService: { seedDailyAttendance: jest.Mock };
  let attendanceReminderService: { remindPendingAttendance: jest.Mock };
  let smsDispatchService: {
    dispatchDailyAbsentees: jest.Mock;
    checkSenderClaimAlert: jest.Mock;
  };
  let feesService: { expireStalePendingPayments: jest.Mock };
  let announcementService: { unpinExpiredExams: jest.Mock };
  let libraryService: {
    expireReadyHolds: jest.Mock;
    sendDueReminders: jest.Mock;
  };

  beforeEach(() => {
    attendanceService = { seedDailyAttendance: jest.fn() };
    attendanceReminderService = { remindPendingAttendance: jest.fn() };
    smsDispatchService = {
      dispatchDailyAbsentees: jest.fn(),
      checkSenderClaimAlert: jest.fn(),
    };
    feesService = { expireStalePendingPayments: jest.fn() };
    announcementService = { unpinExpiredExams: jest.fn() };
    libraryService = {
      expireReadyHolds: jest.fn(),
      sendDueReminders: jest.fn(),
    };
    controller = new InternalController(
      attendanceService as unknown as AttendanceService,
      attendanceReminderService as unknown as AttendanceReminderService,
      smsDispatchService as unknown as SmsDispatchService,
      feesService as unknown as FeesService,
      announcementService as unknown as AnnouncementService,
      libraryService as unknown as LibraryService,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('POST /internal/attendance/seed runs the seed job', async () => {
    attendanceService.seedDailyAttendance.mockResolvedValue(undefined);

    await expect(controller.seedAttendance()).resolves.toEqual({ ok: true });
    expect(attendanceService.seedDailyAttendance).toHaveBeenCalledTimes(1);
    expect(
      attendanceReminderService.remindPendingAttendance,
    ).not.toHaveBeenCalled();
  });

  it('POST /internal/attendance/remind runs the reminder job', async () => {
    attendanceReminderService.remindPendingAttendance.mockResolvedValue(
      undefined,
    );

    await expect(controller.remindAttendance()).resolves.toEqual({
      ok: true,
    });
    expect(
      attendanceReminderService.remindPendingAttendance,
    ).toHaveBeenCalledTimes(1);
    expect(attendanceService.seedDailyAttendance).not.toHaveBeenCalled();
  });

  it('propagates seed errors so Scheduler retries', async () => {
    const error = new Error('database unavailable');
    attendanceService.seedDailyAttendance.mockRejectedValue(error);

    await expect(controller.seedAttendance()).rejects.toBe(error);
  });

  it('propagates reminder errors so Scheduler retries', async () => {
    const error = new Error('database unavailable');
    attendanceReminderService.remindPendingAttendance.mockRejectedValue(error);

    await expect(controller.remindAttendance()).rejects.toBe(error);
  });

  it('POST /internal/attendance/sms-dispatch posts absentees', async () => {
    smsDispatchService.dispatchDailyAbsentees.mockResolvedValue({
      date: '2026-12-29',
      posted: 3,
      sectionsSubmitted: 2,
      sectionsPending: [],
      skippedMissingPhone: 0,
    });

    await expect(controller.dispatchSmsAbsentees()).resolves.toEqual({
      ok: true,
      date: '2026-12-29',
      posted: 3,
      sectionsSubmitted: 2,
      sectionsPending: [],
      skippedMissingPhone: 0,
    });
    expect(smsDispatchService.dispatchDailyAbsentees).toHaveBeenCalledTimes(1);
  });

  it('POST /internal/attendance/sms-alert-check alerts when unclaimed', async () => {
    smsDispatchService.checkSenderClaimAlert.mockResolvedValue({
      date: '2026-12-29',
      alerted: true,
      adminsAlerted: 1,
    });

    await expect(controller.checkSmsAlert()).resolves.toEqual({
      ok: true,
      date: '2026-12-29',
      alerted: true,
      adminsAlerted: 1,
    });
    expect(smsDispatchService.checkSenderClaimAlert).toHaveBeenCalledTimes(1);
  });

  it('propagates sms-dispatch errors so Scheduler retries', async () => {
    const error = new Error('sms server down');
    smsDispatchService.dispatchDailyAbsentees.mockRejectedValue(error);

    await expect(controller.dispatchSmsAbsentees()).rejects.toBe(error);
  });

  it('POST /internal/fees/expire-pending expires stale pending payments', async () => {
    feesService.expireStalePendingPayments.mockResolvedValue({ expired: 2 });

    await expect(controller.expirePendingPayments()).resolves.toEqual({
      ok: true,
      expired: 2,
    });
    expect(feesService.expireStalePendingPayments).toHaveBeenCalledTimes(1);
  });

  it('POST /internal/announcements/unpin-expired unpins finished exams', async () => {
    announcementService.unpinExpiredExams.mockResolvedValue({ unpinned: 3 });

    await expect(controller.unpinExpiredExams()).resolves.toEqual({
      ok: true,
      unpinned: 3,
    });
    expect(announcementService.unpinExpiredExams).toHaveBeenCalledTimes(1);
  });

  it('POST /internal/library/expire-holds expires stale ready holds', async () => {
    libraryService.expireReadyHolds.mockResolvedValue({
      expired: 2,
      holdsAssigned: 1,
    });

    await expect(controller.expireLibraryHolds()).resolves.toEqual({
      ok: true,
      expired: 2,
      holdsAssigned: 1,
    });
    expect(libraryService.expireReadyHolds).toHaveBeenCalledTimes(1);
  });

  it('POST /internal/library/due-reminders sends due and overdue reminders', async () => {
    libraryService.sendDueReminders.mockResolvedValue({
      sent: 4,
      dueSoon: 3,
      overdue: 1,
    });

    await expect(controller.remindLibraryDueDates()).resolves.toEqual({
      ok: true,
      sent: 4,
      dueSoon: 3,
      overdue: 1,
    });
    expect(libraryService.sendDueReminders).toHaveBeenCalledTimes(1);
  });
});
