import { Module } from '@nestjs/common';
import { FeesService } from './fees.service';
import { FeesController } from './fees.controller';
import { LoggerModule } from '@/logger/logger.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { RazorpayService } from './razorpay.service';
import { AuthModule } from '@/auth/auth.module';
import { NotificationModule } from '@/notification/notification.module';

@Module({
  imports: [LoggerModule, PrismaModule, AuthModule, NotificationModule],
  controllers: [FeesController],
  providers: [FeesService, RazorpayService],
  exports: [FeesService],
})
export class FeesModule {}
