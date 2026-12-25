import { Module } from '@nestjs/common';
import { AuthModule } from '@/auth/auth.module';
import { LoggerModule } from '@/logger/logger.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { RedisModule } from '@/redis/redis.module';
import { StudentPerformanceController } from './student-performance.controller';
import { StudentPerformanceService } from './student-performance.service';

@Module({
  imports: [AuthModule, LoggerModule, PrismaModule, RedisModule],
  controllers: [StudentPerformanceController],
  providers: [StudentPerformanceService],
})
export class StudentPerformanceModule {}
