import { Module } from '@nestjs/common';
import { AuthModule } from '@/auth/auth.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { RedisModule } from '@/redis/redis.module';
import { LoggerModule } from '@/logger/logger.module';
import { NotificationModule } from '@/notification/notification.module';
import { CalendarAdminController } from './calendar-admin.controller';
import { CalendarAdminService } from './calendar-admin.service';

@Module({
  imports: [
    AuthModule,
    PrismaModule,
    RedisModule,
    LoggerModule,
    NotificationModule,
  ],
  controllers: [CalendarAdminController],
  providers: [CalendarAdminService],
  exports: [CalendarAdminService],
})
export class CalendarAdminModule {}
