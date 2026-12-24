import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Sentry from '@sentry/node';
import { LoggerService } from '@/logger/logger.service';
import {
  sanitizeQueryValue,
  sanitizeUrl,
  sanitizeValue,
} from '@/common/utils/sentry-sanitize.util';

/**
 * Wraps the Sentry Node SDK so the backend can capture errors and performance
 * data without coupling the rest of the codebase to `@sentry/node`.
 *
 * Initialization is soft-fail: when `SENTRY_DSN` is absent (local dev,
 * test), the SDK is simply not initialised and a message is logged. Nothing
 * crashes.
 *
 * PII is never sent: request `Authorization`/`Cookie` headers and password /
 * token body fields are stripped in `beforeSend`, and no Sentry user context
 * is set from auth data here.
 */
@Injectable()
export class SentryService {
  private initialized = false;

  constructor(
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Call once, as early as possible (see `main.ts`). Idempotent — subsequent
   * calls are no-ops.
   */
  init(): void {
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    const dsn = this.config.get<string>('SENTRY_DSN');
    if (!dsn) {
      this.logger.log(
        'SENTRY_DSN not configured — Sentry error capture disabled.',
        'SentryService',
      );
      return;
    }

    const environment = (
      this.config.get<string>('NODE_ENV') ?? 'development'
    ).toLowerCase();
    const release = this.config.get<string>('SENTRY_RELEASE');

    Sentry.init({
      dsn,
      environment,
      ...(release ? { release } : {}),
      tracesSampleRate: this.sampleRate('SENTRY_TRACES_SAMPLE_RATE'),
      profilesSampleRate: this.sampleRate('SENTRY_PROFILES_SAMPLE_RATE'),
      integrations: [
        Sentry.httpIntegration(),
        Sentry.onUncaughtExceptionIntegration(),
        Sentry.onUnhandledRejectionIntegration(),
      ],
      beforeSend: (event: Sentry.Event): Sentry.Event | null =>
        this.beforeSend(event),
      beforeSendTransaction: (event: Sentry.Event): Sentry.Event | null =>
        this.beforeSendTransaction(event),
    } as unknown as Parameters<typeof Sentry.init>[0]);

    this.logger.log(
      `Sentry initialised (environment=${environment}, release=${release})`,
      'SentryService',
    );
  }

  /**
   * Parses a sample-rate env var into a number in [0, 1]. Defaults to 0 when
   * unset or invalid, matching the Joi schema defaults (`SENTRY_TRACES_SAMPLE_RATE`
   * and `SENTRY_PROFILES_SAMPLE_RATE`). Sentry is initialised before Nest's
   * ConfigModule runs Joi validation, so this fallback must agree with it.
   */
  private sampleRate(key: string): number {
    const raw = this.config.get<string>(key);
    if (raw === undefined || raw === '') {
      return 0;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      this.logger.warn(
        `Invalid ${key}=${raw}, falling back to default`,
        'SentryService',
      );
      return 0;
    }
    return Math.min(Math.max(parsed, 0), 1);
  }

  /**
   * Drops every event in the test environment, then strips secrets from the
   * request before it reaches Sentry.
   */
  private beforeSend(event: Sentry.Event): Sentry.Event | null {
    if (this.isTestEnv()) {
      return null;
    }
    return this.sanitizeEvent(event);
  }

  private beforeSendTransaction(event: Sentry.Event): Sentry.Event | null {
    if (this.isTestEnv()) {
      return null;
    }
    return this.sanitizeEvent(event);
  }

  private isTestEnv(): boolean {
    return (this.config.get<string>('NODE_ENV') ?? '').toLowerCase() === 'test';
  }

  private sanitizeEvent(event: Sentry.Event): Sentry.Event {
    const sanitized: Sentry.Event = { ...event };
    if (event.request) {
      const request = sanitizeValue(event.request) as NonNullable<
        Sentry.Event['request']
      >;
      if (typeof request.url === 'string') {
        request.url = sanitizeUrl(request.url);
      }
      if (event.request.query_string !== undefined) {
        request.query_string = sanitizeQueryValue(
          event.request.query_string,
        ) as typeof request.query_string;
      }
      sanitized.request = request;
    }
    if (event.extra) {
      sanitized.extra = sanitizeValue(event.extra) as Record<string, unknown>;
    }
    if (event.contexts) {
      sanitized.contexts = sanitizeValue(
        event.contexts,
      ) as Sentry.Event['contexts'];
    }
    if (event.tags) {
      sanitized.tags = sanitizeValue(event.tags) as NonNullable<
        Sentry.Event['tags']
      >;
    }
    if (event.breadcrumbs) {
      sanitized.breadcrumbs = sanitizeValue(
        event.breadcrumbs,
      ) as Sentry.Breadcrumb[];
    }
    if (event.user) {
      sanitized.user = sanitizeValue(event.user) as Sentry.User;
    }
    return sanitized;
  }

  /**
   * Capture an arbitrary exception in Sentry. Safe to call even when Sentry
   * is not initialised (Sentry.captureException is a no-op without a DSN).
   */
  captureException(exception: unknown, context?: Sentry.CaptureContext): void {
    Sentry.captureException(exception, context);
  }

  /**
   * Flush buffered events before process exit. Returns true when the queue
   * drained within the timeout.
   */
  flush(timeoutMs = 2000): Promise<boolean> {
    return Sentry.flush(timeoutMs);
  }
}
