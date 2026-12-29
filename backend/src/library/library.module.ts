import { Module } from '@nestjs/common';
import { AuthModule } from '@/auth/auth.module';
import { LoggerModule } from '@/logger/logger.module';
import { NotificationModule } from '@/notification/notification.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { RedisModule } from '@/redis/redis.module';
import { LibraryAccessGuard } from './library-access.guard';
import { LibraryController } from './library.controller';
import { LibraryGuard } from './library.guard';
import { LibraryService } from './library.service';

@Module({
  imports: [
    AuthModule,
    PrismaModule,
    LoggerModule,
    NotificationModule,
    RedisModule,
  ],
  controllers: [LibraryController],
  providers: [LibraryService, LibraryGuard, LibraryAccessGuard],
  exports: [LibraryService],
})
export class LibraryModule {}
