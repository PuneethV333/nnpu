import { Module } from '@nestjs/common';
import { AuthModule } from '@/auth/auth.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { RedisModule } from '@/redis/redis.module';
import { LoggerModule } from '@/logger/logger.module';
import { YearSetupController } from './year-setup.controller';
import { YearSetupService } from './year-setup.service';

@Module({
  imports: [AuthModule, PrismaModule, RedisModule, LoggerModule],
  controllers: [YearSetupController],
  providers: [YearSetupService],
})
export class YearSetupModule {}
