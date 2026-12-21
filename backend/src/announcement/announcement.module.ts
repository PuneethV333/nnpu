import { AnnouncementService } from './announcement.service';
import { AnnouncementController } from './announcement.controller';
import { Module } from '@nestjs/common';
import { AuthModule } from '@/auth/auth.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { LoggerModule } from '@/logger/logger.module';
import { RedisModule } from '@/redis/redis.module';
import { NotificationModule } from '@/notification/notification.module';

@Module({
  imports: [
    AuthModule,
    PrismaModule,
    LoggerModule,
    RedisModule,
    NotificationModule,
  ],
  controllers: [AnnouncementController],
  providers: [AnnouncementService],
  exports: [AnnouncementService],
})
export class AnnouncementModule {}
