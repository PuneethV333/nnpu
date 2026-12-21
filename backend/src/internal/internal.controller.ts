import { Controller, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AttendanceService } from '@/attendance/attendance.service';
import { AttendanceReminderService } from '@/attendance/attendance-reminder.service';
import { AnnouncementService } from '@/announcement/announcement.service';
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
    private readonly announcementService: AnnouncementService,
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

  @Post('announcements/unpin-expired')
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async unpinExpiredExams() {
    const result = await this.announcementService.unpinExpiredExams();
    return { ok: true, ...result };
  }
}
