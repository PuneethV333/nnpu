import { Module } from '@nestjs/common';
import { AuthModule } from '@/auth/auth.module';
import { LoggerModule } from '@/logger/logger.module';
import { NotificationModule } from '@/notification/notification.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { RedisModule } from '@/redis/redis.module';
import { InventoryController } from './inventory.controller';
import { InventoryGuard } from './inventory.guard';
import { InventoryInChargeGuard } from './inventory-in-charge.guard';
import { InventoryService } from './inventory.service';

@Module({
  imports: [
    AuthModule,
    PrismaModule,
    LoggerModule,
    NotificationModule,
    RedisModule,
  ],
  controllers: [InventoryController],
  providers: [InventoryService, InventoryGuard, InventoryInChargeGuard],
  exports: [InventoryService],
})
export class InventoryModule {}
