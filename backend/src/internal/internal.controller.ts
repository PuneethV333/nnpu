import { Controller, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AttendanceService } from '@/attendance/attendance.service';
import { AttendanceReminderService } from '@/attendance/attendance-reminder.service';
import { SmsDispatchService } from '@/attendance/sms-dispatch.service';
import { FeesService } from '@/fees/fees.service';
import { AnnouncementService } from '@/announcement/announcement.service';
import { LibraryService } from '@/library/library.service';
import { SchedulerAuthGuard } from './scheduler-auth.guard';

/**
 * Internal endpoints invoked by Cloud Scheduler. Because URI versioning is
 * enabled globally, the deployed paths are `/v1/internal/...`.
 */
@Controller('internal')
@UseGuards(SchedulerAuthGuard)
export class InternalController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly attendanceReminderService: AttendanceReminderService,
    private readonly smsDispatchService: SmsDispatchService,
    private readonly feesService: FeesService,
    private readonly announcementService: AnnouncementService,
    private readonly libraryService: LibraryService,
  ) {}

  @Post('attendance/seed')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async seedAttendance() {
    await this.attendanceService.seedDailyAttendance();
    return { ok: true };
  }

  @Post('attendance/remind')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async remindAttendance() {
    await this.attendanceReminderService.remindPendingAttendance();
    return { ok: true };
  }

  @Post('attendance/sms-dispatch')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async dispatchSmsAbsentees() {
    const result = await this.smsDispatchService.dispatchDailyAbsentees();
    return { ok: true, ...result };
  }

  @Post('attendance/sms-alert-check')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async checkSmsAlert() {
    const result = await this.smsDispatchService.checkSenderClaimAlert();
    return { ok: true, ...result };
  }

  @Post('fees/expire-pending')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async expirePendingPayments() {
    const result = await this.feesService.expireStalePendingPayments();
    return { ok: true, ...result };
  }

  @Post('announcements/unpin-expired')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async unpinExpiredExams() {
    const result = await this.announcementService.unpinExpiredExams();
    return { ok: true, ...result };
  }

  @Post('library/expire-holds')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async expireLibraryHolds() {
    const result = await this.libraryService.expireReadyHolds();
    return { ok: true, ...result };
  }

  @Post('library/due-reminders')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async remindLibraryDueDates() {
    const result = await this.libraryService.sendDueReminders();
    return { ok: true, ...result };
  }
}
