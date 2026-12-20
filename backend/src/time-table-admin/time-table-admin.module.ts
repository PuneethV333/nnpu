import { Module } from '@nestjs/common';
import { AuthModule } from '@/auth/auth.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { NotificationModule } from '@/notification/notification.module';
import { TimetableAdminController } from './time-table-admin.controller';
import { TimetableAdminService } from './time-table-admin.service';

@Module({
  imports: [AuthModule, PrismaModule, NotificationModule],
  controllers: [TimetableAdminController],
  providers: [TimetableAdminService],
})
export class TimetableAdminModule {}
