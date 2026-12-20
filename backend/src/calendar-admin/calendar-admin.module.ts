import { Module } from '@nestjs/common';
import { AuthModule } from '@/auth/auth.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { RedisModule } from '@/redis/redis.module';
import { LoggerModule } from '@/logger/logger.module';
import { CalendarAdminController } from './calendar-admin.controller';
import { CalendarAdminService } from './calendar-admin.service';

@Module({
  imports: [AuthModule, PrismaModule, RedisModule, LoggerModule],
  controllers: [CalendarAdminController],
  providers: [CalendarAdminService],
})
export class CalendarAdminModule {}
