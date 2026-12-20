import { Module } from '@nestjs/common';
import { AttendanceModule } from '@/attendance/attendance.module';
import { InternalController } from './internal.controller';
import { SchedulerAuthGuard } from './scheduler-auth.guard';

@Module({
  imports: [AttendanceModule],
  controllers: [InternalController],
  providers: [SchedulerAuthGuard],
})
export class InternalModule {}
