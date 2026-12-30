import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Joi from 'joi';
import { AuthModule } from './auth/auth.module';
import { RedisModule } from './redis/redis.module';
import { LoggerModule } from './logger/logger.module';
import { PrismaModule } from './prisma/prisma.module';
import { CalendarModule } from './calendar/calendar.module';
import { AttendanceModule } from './attendance/attendance.module';
import { NotificationModule } from './notification/notification.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { LoggerService } from './logger/logger.service';
import { createRedisThrottlerStorage } from './common/throttler/fail-open-redis-throttler.storage';
import { InternalModule } from './internal/internal.module';
import { FirebaseModule } from './firebase/firebase.module';
import { MarksModule } from './marks/marks.module';
import { FeesModule } from './fees/fees.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { AnnouncementModule } from './announcement/announcement.module';
import { TimeTableModule } from './time-table/time-table.module';
import { TimetableAdminModule } from './time-table-admin/time-table-admin.module';
import { CalendarAdminModule } from './calendar-admin/calendar-admin.module';
import { YearSetupModule } from './year-setup/year-setup.module';
import { EnrollmentModule } from './enrollment/enrollment.module';
import { MailModule } from './mail/mail.module';
import { UsersModule } from './users/users.module';
import { SectionsModule } from './sections/sections.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { CombinationsModule } from './combinations/combinations.module';
import { SubjectsModule } from './subjects/subjects.module';
import { SentryModule } from './sentry/sentry.module';
import { ObservabilityModule } from './observability/observability.module';
import { StudentPerformanceModule } from './student-performance/student-performance.module';
import { LibraryModule } from './library/library.module';
import { InventoryModule } from './inventory/inventory.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validationSchema: Joi.object({
        DATABASE_URL: Joi.string().required(),
        DIRECT_URL: Joi.string().optional(),
        DB_POOL_MAX: Joi.number().integer().min(1).default(15),
        // A short or absent signing key silently weakens every JWT. The local
        // secret is 86 chars, so a floor of 32 costs nothing and catches a
        // truncated or placeholder value at boot rather than in production.
        JWT_SECRET: Joi.string().min(32).required(),
        // JWT_EXPIRES_IN: Joi.string().required(),
        JWT_ACCESS_EXPIRES_IN: Joi.string().required(),
        PORT: Joi.number().default(5000),
        // Was `.required()` with no constraint, so a typo like NODE_ENV=prod or
        // NODE_ENV=Production silently behaved as development. `dev` is accepted
        // because that is what local .env files use.
        NODE_ENV: Joi.string()
          .valid('development', 'dev', 'test', 'production')
          .required(),
        // Optional shared fallback. Per-module URLs below are preferred; a
        // module only falls back to REDIS_URL when its own URL is blank.
        REDIS_URL: Joi.string().allow('').optional(),
        // Per-module Redis. Each module gets its own ioredis client; these
        // fields point it at a dedicated Redis database or instance.
        REDIS_AUTH_URL: Joi.string().allow('').optional(),
        REDIS_PROFILE_URL: Joi.string().allow('').optional(),
        REDIS_TIMETABLE_URL: Joi.string().allow('').optional(),
        REDIS_ATTENDANCE_URL: Joi.string().allow('').optional(),
        REDIS_CALENDAR_URL: Joi.string().allow('').optional(),
        REDIS_ANNOUNCEMENT_URL: Joi.string().allow('').optional(),
        REDIS_SECTIONS_URL: Joi.string().allow('').optional(),
        REDIS_THROTTLE_URL: Joi.string().allow('').optional(),
        REDIS_AUTH_DB: Joi.number()
          .integer()
          .min(0)
          .max(15)
          .empty('')
          .default(0),
        REDIS_PROFILE_DB: Joi.number()
          .integer()
          .min(0)
          .max(15)
          .empty('')
          .default(0),
        REDIS_TIMETABLE_DB: Joi.number()
          .integer()
          .min(0)
          .max(15)
          .empty('')
          .default(0),
        REDIS_ATTENDANCE_DB: Joi.number()
          .integer()
          .min(0)
          .max(15)
          .empty('')
          .default(0),
        REDIS_CALENDAR_DB: Joi.number()
          .integer()
          .min(0)
          .max(15)
          .empty('')
          .default(0),
        REDIS_ANNOUNCEMENT_DB: Joi.number()
          .integer()
          .min(0)
          .max(15)
          .empty('')
          .default(0),
        REDIS_SECTIONS_DB: Joi.number()
          .integer()
          .min(0)
          .max(15)
          .empty('')
          .default(0),
        REDIS_THROTTLE_DB: Joi.number()
          .integer()
          .min(0)
          .max(15)
          .empty('')
          .default(0),
        // Observability thresholds (milliseconds).
        SLOW_REQUEST_MS: Joi.number().integer().min(1).default(1000),
        SLOW_QUERY_MS: Joi.number().integer().min(1).default(200),
        FIREBASE_PROJECT_ID: Joi.string().required(),
        FIREBASE_CLIENT_EMAIL: Joi.string().required(),
        FIREBASE_PRIVATE_KEY: Joi.string().required(),
        RAZORPAY_KEY_ID: Joi.string().required(),
        RAZORPAY_KEY_SECRET: Joi.string().required(),
        RAZORPAY_WEBHOOK_SECRET: Joi.string().required(),
        CORS_ORIGINS: Joi.string().optional(),
        CRON_AUDIENCE: Joi.string().required(),
        SCHEDULER_SA_EMAIL: Joi.string().required(),
        CLIENT_ID: Joi.string().optional(),
        CLIENT_SECRET: Joi.string().optional(),
        REFRESH_TOKEN: Joi.string().optional(),
        ACCESS_TOKEN: Joi.string().optional(),
        SMTP_HOST: Joi.string().required(),
        SMTP_PORT: Joi.number().required(),
        SMTP_SECURE: Joi.string().optional(),
        SMTP_USER: Joi.string().required(),
        SMTP_PASS: Joi.string().required(),
        SMTP_FROM: Joi.string().required(),
        // Validated, not just accepted. `Intl.DateTimeFormat` throws a
        // `RangeError` on an unknown zone at the *first call that needs a date*,
        // so a typo here (it was `Asia/Banglore`) turned every date-dependent
        // endpoint into a runtime 500 — dashboard, attendance roster, calendar,
        // crons — while the app booted and looked perfectly healthy. Failing at
        // boot is the only place this is cheap to notice.
        // VimaSMS integration. Optional in Joi so local/CI boots without the
        // VimaSMS server still work; the dispatch endpoints fail closed with a
        // clear 503 if these are missing when the Scheduler job runs.
        SMS_SERVER_URL: Joi.string()
          .allow('')
          .custom((value: string, helpers) => {
            if (!value) return value;
            try {
              const url = new URL(value);
              if (url.protocol !== 'https:') {
                return helpers.message({
                  custom: 'SMS_SERVER_URL must use https://',
                });
              }
              return value;
            } catch {
              return helpers.message({
                custom: 'SMS_SERVER_URL must be a valid URL',
              });
            }
          }, 'https-url')
          .optional(),
        SMS_NNPU_API_KEY: Joi.string().min(16).allow('').optional(),
        SMS_ALERT_AFTER_MINUTES: Joi.number().integer().min(1).default(15),
        SCHOOL_TIMEZONE: Joi.string().custom((value: string, helpers) => {
          try {
            new Intl.DateTimeFormat('en-CA', { timeZone: value }).format(
              new Date(0),
            );
            return value;
          } catch {
            return helpers.message({
              custom: `"${value}" is not a valid IANA time zone. Pick one from Intl.supportedValuesOf('timeZone') — for NNPU that is "Asia/Kolkata".`,
            });
          }
        }, 'iana-timezone'),
        // Configurable constants (with defaults matching current hardcoded values)
        DEFAULT_PASSWORD: Joi.string().min(6).default('nnpu123'),
        ATTENDANCE_EDIT_GRACE_DAYS: Joi.number()
          .integer()
          .min(0)
          .max(30)
          .default(1),
        UNLINKED_PENDING_TTL_MS: Joi.number()
          .integer()
          .min(1000)
          .default(120000),
        LINKED_PENDING_TTL_MS: Joi.number()
          .integer()
          .min(1000)
          .default(1800000),
        // Sentry error/performance monitoring. SENTRY_DSN is optional — when
        // absent (or empty, as in .env.example) the SDK is not initialised and
        // no events are sent (soft-fail). `.allow('')` is required because
        // dotenv yields an empty string for `SENTRY_DSN=`, which Joi rejects by
        // default and would otherwise crash boot despite the var being optional.
        SENTRY_DSN: Joi.string().uri().allow('').optional(),
        SENTRY_RELEASE: Joi.string().allow('').optional(),
        SENTRY_TRACES_SAMPLE_RATE: Joi.number().min(0).max(1).default(0),
        SENTRY_PROFILES_SAMPLE_RATE: Joi.number().min(0).max(1).default(0),
      }),
    }),
    ThrottlerModule.forRootAsync({
      imports: [LoggerModule],
      inject: [ConfigService, LoggerService],
      useFactory: (config: ConfigService, logger: LoggerService) => {
        const redisUrl =
          config.get<string>('REDIS_THROTTLE_URL')?.trim() ||
          config.get<string>('REDIS_URL')?.trim();
        if (!redisUrl) {
          throw new Error(
            'REDIS_THROTTLE_URL or REDIS_URL must be configured for rate limiting',
          );
        }

        return {
          throttlers: [
            {
              // 100 requests/minute is deliberately generous for normal app use.
              // Sensitive routes retain their tighter @Throttle() overrides.
              ttl: 60_000,
              limit: 100,
              blockDuration: 60_000,
            },
          ],
          // Shared Redis store so limits are enforced across Cloud Run
          // instances. Redis outages fail open inside the storage wrapper.
          storage: createRedisThrottlerStorage(
            redisUrl,
            logger,
            config.get<number>('REDIS_THROTTLE_DB') ?? 0,
          ),
        };
      },
    }),
    InternalModule,
    AuthModule,
    RedisModule,
    LoggerModule,
    PrismaModule,
    CalendarModule,
    CalendarAdminModule,
    YearSetupModule,
    AttendanceModule,
    NotificationModule,
    FirebaseModule,
    MarksModule,
    FeesModule,
    OnboardingModule,
    AnnouncementModule,
    TimeTableModule,
    TimetableAdminModule,
    EnrollmentModule,
    MailModule,
    UsersModule,
    SectionsModule,
    DashboardModule,
    CombinationsModule,
    SubjectsModule,
    SentryModule,
    ObservabilityModule,
    StudentPerformanceModule,
    LibraryModule,
    InventoryModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
