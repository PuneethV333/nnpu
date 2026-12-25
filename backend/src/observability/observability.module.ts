import { Module } from '@nestjs/common';
import { LoggerModule } from '@/logger/logger.module';
import { MetricsController } from './metrics.controller';

@Module({
  imports: [LoggerModule],
  controllers: [MetricsController],
})
export class ObservabilityModule {}
