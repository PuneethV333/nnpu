import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LoggerModule } from '@/logger/logger.module';
import { SentryService } from './sentry.service';

@Module({
  imports: [ConfigModule, LoggerModule],
  providers: [SentryService],
  exports: [SentryService],
})
export class SentryModule {}
