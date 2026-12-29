import { Module } from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { AttendanceController } from './attendance.controller';
import { PrismaModule } from '@/prisma/prisma.module';
import { LoggerModule } from '@/logger/logger.module';
import { RedisModule } from '@/redis/redis.module';
import { AuthModule } from '@/auth/auth.module';
import { AttendanceReminderService } from './attendance-reminder.service';
import { SmsDispatchService } from './sms-dispatch.service';
import { FirebaseModule } from '@/firebase/firebase.module';
import { NotificationModule } from '@/notification/notification.module';
import { ConstantsModule } from '@/common/constants/constants.module';

@Module({
  imports: [
    PrismaModule,
    LoggerModule,
    RedisModule,
    AuthModule,
    FirebaseModule,
    NotificationModule,
    ConstantsModule,
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceReminderService, SmsDispatchService],
  exports: [AttendanceService, AttendanceReminderService, SmsDispatchService],
})
export class AttendanceModule {}
