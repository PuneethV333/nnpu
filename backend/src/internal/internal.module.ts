import { Module } from '@nestjs/common';
import { AnnouncementModule } from '@/announcement/announcement.module';
import { AttendanceModule } from '@/attendance/attendance.module';
import { FeesModule } from '@/fees/fees.module';
import { LibraryModule } from '@/library/library.module';
import { InternalController } from './internal.controller';
import { SchedulerAuthGuard } from './scheduler-auth.guard';

@Module({
  imports: [AttendanceModule, FeesModule, AnnouncementModule, LibraryModule],
  controllers: [InternalController],
  providers: [SchedulerAuthGuard],
})
export class InternalModule {}
