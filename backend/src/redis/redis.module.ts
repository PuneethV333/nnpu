import { Global, Module } from '@nestjs/common';
import {
  AnnouncementRedisService,
  AttendanceRedisService,
  AuthRedisService,
  CalendarRedisService,
  ProfileRedisService,
  SectionsRedisService,
  TimetableRedisService,
} from './redis.service';
import { REDIS_MODULE_SPECS, type RedisModuleKey } from './redis.constants';
import { Redis, type RedisOptions } from 'ioredis';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from '@/logger/logger.module';

const redisFactory = (
  config: ConfigService,
  moduleKey: RedisModuleKey,
): Redis => {
  const spec = REDIS_MODULE_SPECS[moduleKey];
  const moduleUrl = config.get<string>(spec.urlEnv)?.trim();
  const url = moduleUrl || config.get<string>('REDIS_URL')?.trim();
  if (!url) {
    throw new Error(
      `[redis:${spec.label}] neither ${spec.urlEnv} nor REDIS_URL is configured`,
    );
  }

  const options: RedisOptions = {
    maxRetriesPerRequest: 3,
    retryStrategy: (times) => Math.min(times * 100, 3000),
    reconnectOnError: (err) => err.message.includes('READONLY'),
  };

  const rawDb = config.get<string | number>(spec.dbEnv);
  if (rawDb !== undefined && rawDb !== null && `${rawDb}`.trim() !== '') {
    const db = Number(rawDb);
    if (!Number.isInteger(db) || db < 0 || db > 15) {
      throw new Error(
        `[redis:${spec.label}] ${spec.dbEnv} must be an integer between 0 and 15`,
      );
    }
    options.db = db;
  }

  return new Redis(url, options);
};

const moduleClientProvider = (moduleKey: RedisModuleKey) => ({
  provide: REDIS_MODULE_SPECS[moduleKey].token,
  inject: [ConfigService],
  useFactory: (config: ConfigService): Redis => redisFactory(config, moduleKey),
});

@Global()
@Module({
  imports: [LoggerModule],
  providers: [
    moduleClientProvider('auth'),
    moduleClientProvider('profile'),
    moduleClientProvider('timetable'),
    moduleClientProvider('attendance'),
    moduleClientProvider('calendar'),
    moduleClientProvider('announcement'),
    moduleClientProvider('sections'),
    AuthRedisService,
    ProfileRedisService,
    TimetableRedisService,
    AttendanceRedisService,
    CalendarRedisService,
    AnnouncementRedisService,
    SectionsRedisService,
  ],
  exports: [
    AuthRedisService,
    ProfileRedisService,
    TimetableRedisService,
    AttendanceRedisService,
    CalendarRedisService,
    AnnouncementRedisService,
    SectionsRedisService,
  ],
})
export class RedisModule {}
